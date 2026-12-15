#!/usr/bin/env bash
# Server-side frontend deployment script for TAHAnalyse.
# Usage: ./deploy_frontend.sh <test|prod> <prebuild|deploy>

set -euo pipefail

ensure_node() {
  if ! command -v node >/dev/null 2>&1; then
    local nvm_node_bin
    nvm_node_bin=$(ls -1d "$HOME"/.nvm/versions/node/v22*/bin 2>/dev/null | sort -V | tail -n 1 || true)
    if [[ -n "$nvm_node_bin" ]]; then
      export PATH="${nvm_node_bin}:${PATH}"
    fi
  fi
  if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Node.js is not installed or not in PATH."
    exit 1
  fi
}

main() {
  local env="${1:-}"
  local mode="${2:-deploy}"
  local base_path="${ALGOHOPPER_BASE_PATH:-/opt/algohopper}"

  if [[ "$env" != "test" && "$env" != "prod" ]]; then
    echo "ERROR: Invalid environment '$env'. Expected 'test' or 'prod'."
    exit 1
  fi

  if [[ "$mode" != "prebuild" && "$mode" != "deploy" ]]; then
    echo "ERROR: Invalid mode '$mode'. Expected 'prebuild' or 'deploy'."
    exit 1
  fi

  if [[ "$env" == "test" && "$mode" == "prebuild" ]]; then
    mode="deploy"
  fi

  local branch="dev"
  if [[ "$env" == "prod" ]]; then
    branch="main"
  fi

  local root_dir="${base_path}/${env}/frontend"
  local source_dir="${root_dir}/source"
  local releases_dir="${root_dir}/releases"
  local env_file="${root_dir}/.env"

  echo "=== TAHAnalyse Frontend (${env} / ${mode} / branch=${branch}) ==="
  echo "Root: ${root_dir}"

  if [[ ! -d "${source_dir}/.git" ]]; then
    echo "ERROR: Git repo not initialized at ${source_dir}."
    exit 1
  fi

  if [[ ! -f "${env_file}" ]]; then
    echo "ERROR: Missing ${env_file}."
    exit 1
  fi

  ensure_node
  echo "Using Node $(node -v)"

  cd "${source_dir}"

  echo "Fetching latest origin/${branch}..."
  git fetch origin "${branch}"
  git checkout -B "${branch}" "origin/${branch}"
  git reset --hard "origin/${branch}"

  local short_sha
  short_sha=$(git rev-parse --short HEAD)
  echo "Checked out commit: ${short_sha}"

  echo "=== Deployment environment diagnostics ==="

  echo "User: $(whoami)"
  echo "HOME: $HOME"
  echo "Node: $(which node)"
  echo "Node version: $(node -v)"
  echo "NPM: $(which npm)"
  echo "NPM version: $(npm -v)"

  echo "ESBUILD_BINARY_PATH: ${ESBUILD_BINARY_PATH:-NOT SET}"

  echo "NPM cache: $(npm config get cache)"

  echo "=== Existing esbuild configuration ==="
  env | grep -i esbuild || true

  npm ci

  if [[ "$mode" == "prebuild" ]]; then
    echo "Running TypeScript prebuild check..."
    npx tsc --noEmit
    echo "=== Prod frontend prebuild complete (${short_sha}). Live current symlink untouched. ==="
    return 0
  fi

  rm -f .env.production .env.local .env.development
  cp "${env_file}" .env

  echo "Building production bundle..."
  npm run build

  local release_name
  release_name="$(date -u +%Y%m%d_%H%M%S)_${short_sha}"
  local release_path="${releases_dir}/${release_name}"

  mkdir -p "${release_path}"
  cp -a dist/. "${release_path}/"
  ln -sfn "${release_path}" "${root_dir}/current"

  local active_release
  active_release=$(readlink -f "${root_dir}/current" || true)

  cd "${releases_dir}"
  ls -1dt */ 2>/dev/null | tail -n +4 | while read -r old_rel; do
    local old_path="${releases_dir}/${old_rel%/}"
    if [[ "$old_path" != "$active_release" ]]; then
      rm -rf "$old_path"
    fi
  done

  echo "=== TAHAnalyse Frontend ${env} deploy complete (${release_name} -> ${root_dir}/current) ==="
}

main "$@"
