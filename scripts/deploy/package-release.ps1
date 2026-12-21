param(
  [string]$OutputDirectory = "dist"
)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$outputRoot = Join-Path $projectRoot $OutputDirectory
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$archive = Join-Path $outputRoot "skylog-vm-$stamp.tar.gz"

New-Item -ItemType Directory -Force -Path $outputRoot | Out-Null

Push-Location $projectRoot
try {
  tar `
    -czf $archive `
    Dockerfile .dockerignore .npmrc package.json package-lock.json `
    svelte.config.js vite.config.ts tsconfig.json `
    docker-compose.vm.yml src static db scripts
  if ($LASTEXITCODE -ne 0) { throw "Release archive creation failed." }
} finally {
  Pop-Location
}

Write-Host "Created $archive"
Write-Host "The archive excludes .env, database backups, data, dependencies, and Git metadata."
