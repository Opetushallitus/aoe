#!/usr/bin/env bash
set -o errexit -o nounset -o pipefail

# shellcheck source=../scripts/common-functions.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../scripts/common-functions.sh"
#
# shellcheck source=./deploy-functions.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/deploy-functions.sh"

trap clean EXIT

compose="docker compose -p aoe_ci -f docker-compose.ci-playwright.yml"

readonly compose

function clean {
  $compose down
}

function run_playwright_tests {
  if ! $compose run --rm --quiet-pull test-runner; then
    $compose logs --no-color
    fatal "Playwright tests failed"
  fi
}

function main {
  echo "$repo"
  cd "$repo"
  use_correct_node_version
  require_command "docker"

  if running_on_gh_actions; then
    export AOE_WEB_BACKEND_TAG="${github_registry}aoe-web-backend:${revision}"
  fi

  build_frontend
  run_playwright_tests
}

main "$@"
