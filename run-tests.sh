#!/usr/bin/env bash
set -o errexit -o nounset -o pipefail
source "$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )/scripts/common-functions.sh"

readonly playwright_ui_port=9324

function run_unit_tests {
  pushd "$repo/aoe-web-backend"
  npm_ci_if_package_lock_has_changed
  npm test
  popd
}

function require_local_stack {
  require_docker
  local -r status=$(docker inspect --format '{{.State.Health.Status}}' aoe-web-backend 2>/dev/null || true)
  if [[ "${status}" != "healthy" ]]; then
    fatal "aoe-web-backend is ${status:-not running}. Start the local stack with 'task start' first."
  fi
}

function run_playwright_tests {
  if [[ " $* " == *" --ui "* ]]; then
    set -- "$@" --ui-host=0.0.0.0 "--ui-port=${playwright_ui_port}"
    info "Playwright UI: open http://localhost:${playwright_ui_port}"
  fi
  local -r nginx_ip=$(docker inspect --format '{{(index .NetworkSettings.Networks "aoe_local-dev").IPAddress}}' nginx)
  docker run --rm --init --ipc=host \
    --network aoe_local-dev \
    --add-host "demo.aoe.fi:${nginx_ip}" \
    --publish "127.0.0.1:${playwright_ui_port}:${playwright_ui_port}" \
    --volume "${repo}:${repo}" \
    --volume "${repo}/playwright/node_modules" \
    --workdir "${repo}/playwright" \
    "mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble" \
    bash -c 'npm ci --no-audit --no-fund && npx --no playwright test "$@"' -- "$@"
}

function main {
  require_local_stack
  use_correct_node_version

  run_unit_tests
  run_playwright_tests "$@"
}

main "$@"
