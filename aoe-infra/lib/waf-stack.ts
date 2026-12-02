import { Stack, StackProps } from 'aws-cdk-lib'
import { CfnLoggingConfiguration, CfnWebACL } from 'aws-cdk-lib/aws-wafv2'
import { Construct } from 'constructs'
import RuleActionOverrideProperty = CfnWebACL.RuleActionOverrideProperty
import RuleProperty = CfnWebACL.RuleProperty
import StatementProperty = CfnWebACL.StatementProperty

interface WafStackProps extends StackProps {
  environment: string
  // 'count' only records matches; switch to 'block' once false positives are handled.
  mode: 'count' | 'block'
  // Bucket in eu-west-1, so no logs are stored in us-east-1.
  logBucketName: string
}

// Requests per IP per 5 minutes. Tune from the count-mode metrics before blocking.
const RATE_LIMIT = 3000
const OAI_PMH_RATE_LIMIT = 10000
const IP_REPUTATION_RATE_LIMIT = 100

const OAI_PMH_PATH_PREFIXES = ['/meta/oaipmh', '/meta/v2/oaipmh']

function countManagedRule(name: string): RuleActionOverrideProperty {
  return {
    name,
    actionToUse: { count: {} }
  }
}

function blockManagedRuleGroup(
  name: string,
  priority: number,
  block: boolean,
  ruleActionOverrides?: RuleActionOverrideProperty[]
): RuleProperty {
  return {
    name,
    priority,
    overrideAction: block ? { none: {} } : { count: {} },
    statement: {
      managedRuleGroupStatement: {
        vendorName: 'AWS',
        name,
        ruleActionOverrides
      }
    },
    visibilityConfig: visibilityConfig(name)
  }
}

function visibilityConfig(metricName: string) {
  return {
    metricName,
    cloudWatchMetricsEnabled: true,
    sampledRequestsEnabled: false
  }
}

const MANAGED_LABELS = {
  ipReputation: 'awswaf:managed:aws:amazon-ip-list:AWSManagedIPReputationList',
  cookieSize: 'awswaf:managed:aws:core-rule-set:SizeRestrictions_Cookie_Header',
  missingUserAgent: 'awswaf:managed:aws:core-rule-set:NoUserAgent_Header'
}

// CloudFront web ACLs are global (enforced at the edge) but must be created in us-east-1.
export class WafStack extends Stack {
  readonly webAclArn: string
  constructor(scope: Construct, id: string, props: WafStackProps) {
    super(scope, id, props)

    const block = props.mode === 'block'

    const oaiPmhPath: StatementProperty = {
      orStatement: {
        statements: OAI_PMH_PATH_PREFIXES.map((prefix) => ({
          byteMatchStatement: {
            fieldToMatch: { uriPath: {} },
            positionalConstraint: 'STARTS_WITH',
            searchString: prefix,
            textTransformations: [{ priority: 0, type: 'NONE' }]
          }
        }))
      }
    }

    const rateRule = (
      name: string,
      priority: number,
      limit: number,
      scopeDownStatement: StatementProperty
    ): RuleProperty => ({
      name,
      priority,
      action: block ? { block: {} } : { count: {} },
      statement: { rateBasedStatement: { aggregateKeyType: 'IP', limit, scopeDownStatement } },
      visibilityConfig: visibilityConfig(name)
    })

    const ipReputationRateLimitRule: RuleProperty = {
      name: 'IpReputationRateLimit',
      priority: 13,
      action: { count: {} },
      statement: {
        rateBasedStatement: {
          aggregateKeyType: 'IP',
          limit: IP_REPUTATION_RATE_LIMIT,
          scopeDownStatement: {
            labelMatchStatement: { scope: 'LABEL', key: MANAGED_LABELS.ipReputation }
          }
        }
      },
      visibilityConfig: visibilityConfig('IpReputationRateLimit')
    }

    const materialHeadRequest: StatementProperty = {
      andStatement: {
        statements: [
          {
            byteMatchStatement: {
              fieldToMatch: { method: {} },
              positionalConstraint: 'EXACTLY',
              searchString: 'HEAD',
              textTransformations: [{ priority: 0, type: 'NONE' }]
            }
          },
          {
            regexMatchStatement: {
              fieldToMatch: { uriPath: {} },
              regexString: '^/materiaali/[0-9]+/?$',
              textTransformations: [{ priority: 0, type: 'NONE' }]
            }
          }
        ]
      }
    }

    const noUserAgentOutsideMaterialHeadRule: RuleProperty = {
      name: 'NoUserAgentOutsideMaterialHead',
      priority: 21,
      action: block ? { block: {} } : { count: {} },
      statement: {
        andStatement: {
          statements: [
            { labelMatchStatement: { scope: 'LABEL', key: MANAGED_LABELS.missingUserAgent } },
            { notStatement: { statement: materialHeadRequest } }
          ]
        }
      },
      visibilityConfig: visibilityConfig('NoUserAgentOutsideMaterialHead')
    }

    const webAcl = new CfnWebACL(this, 'WebAcl', {
      name: `aoe-${props.environment}`,
      scope: 'CLOUDFRONT',
      defaultAction: { allow: {} },
      visibilityConfig: visibilityConfig(`aoe-${props.environment}`),
      rules: [
        rateRule('RateLimit', 0, RATE_LIMIT, { notStatement: { statement: oaiPmhPath } }),
        rateRule('OaiPmhRateLimit', 1, OAI_PMH_RATE_LIMIT, oaiPmhPath),
        blockManagedRuleGroup('AWSManagedRulesAmazonIpReputationList', 10, block, [
          countManagedRule('AWSManagedIPReputationList')
        ]),
        blockManagedRuleGroup('AWSManagedRulesKnownBadInputsRuleSet', 11, block),
        blockManagedRuleGroup('AWSManagedRulesCommonRuleSet', 12, block, [
          // AOE uploads exceed the size rule's fixed limit. Multer enforces the application limit.
          countManagedRule('SizeRestrictions_BODY'),
          countManagedRule('SizeRestrictions_Cookie_HEADER'),
          countManagedRule('NoUserAgent_HEADER')
        ]),
        ipReputationRateLimitRule,
        // Evaluate the AWS labels after the managed groups have applied them.
        noUserAgentOutsideMaterialHeadRule
      ]
    })

    new CfnLoggingConfiguration(this, 'WafLogging', {
      resourceArn: webAcl.attrArn,
      logDestinationConfigs: [`arn:aws:s3:::${props.logBucketName}`],
      // Counted false positives come from logged-in users; keep their sessions out of the logs.
      redactedFields: [
        { singleHeader: { Name: 'authorization' } },
        { singleHeader: { Name: 'cookie' } }
      ],
      // Keep tuned managed-rule matches visible even if the request has no other Count match.
      // loggingFilter is untyped, so CDK passes it through and the keys must be PascalCase.
      loggingFilter: {
        DefaultBehavior: 'DROP',
        Filters: [
          {
            Behavior: 'KEEP',
            Requirement: 'MEETS_ANY',
            Conditions: [
              { ActionCondition: { Action: 'BLOCK' } },
              { ActionCondition: { Action: 'COUNT' } },
              { LabelNameCondition: { LabelName: MANAGED_LABELS.ipReputation } },
              { LabelNameCondition: { LabelName: MANAGED_LABELS.cookieSize } },
              { LabelNameCondition: { LabelName: MANAGED_LABELS.missingUserAgent } }
            ]
          }
        ]
      }
    })

    this.webAclArn = webAcl.attrArn
  }
}
