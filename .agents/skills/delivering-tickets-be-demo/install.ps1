# One-command install of the delivering-tickets skill (Windows PowerShell 5.1+ / PowerShell 7+).
#   irm <raw>/install.ps1 | iex                                       # global: every project on this machine
#   & ([scriptblock]::Create((irm <raw>/install.ps1))) -Project       # this project only (run from its root)
#   & ([scriptblock]::Create((irm <raw>/install.ps1))) -Project -Dir C:\path\to\project
#   ... -DryRun                                                       # clone or update, then print the plan only
# With `| iex` no parameters can be passed: set $env:DT_SCOPE = 'project' first instead.
# Env: DT_REPO (git URL), DT_REF (branch or tag, default main).
param(
  [switch]$Project,
  [string]$Dir = (Get-Location).Path,
  [switch]$DryRun
)

# Wrapped in a function so `throw` stops the install without closing the shell that ran `iex`.
function Install-DeliveringTickets {
  param([bool]$ProjectScope, [string]$ProjectDir, [bool]$PlanOnly)
  $ErrorActionPreference = 'Stop'
  $repo = if ($env:DT_REPO) { $env:DT_REPO } else { 'https://github.com/LuongCongThanh/delivery-ticket.git' }
  $ref = if ($env:DT_REF) { $env:DT_REF } else { 'main' }
  $name = 'delivering-tickets'

  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'delivering-tickets: git is required' }
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'delivering-tickets: Node.js >= 18.17 is required' }
  $version = [version]((node --version).TrimStart('v'))
  if ($version -lt [version]'18.17.0') { throw "delivering-tickets: Node.js >= 18.17 is required (found $version)" }

  if ($ProjectScope) {
    if (-not (Test-Path -LiteralPath $ProjectDir -PathType Container)) { throw "delivering-tickets: project folder not found: $ProjectDir" }
    $ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path
    $dest = Join-Path $ProjectDir ".agents\skills\$name"
  } else {
    $dest = Join-Path $HOME ".agents\skills\$name"
  }

  if (Test-Path -LiteralPath (Join-Path $dest '.git')) {
    Write-Host "UPDATE $dest"
    git -C $dest pull --ff-only --quiet
    if ($LASTEXITCODE -ne 0) { throw 'delivering-tickets: git pull failed' }
  } elseif (Test-Path -LiteralPath $dest) {
    throw "delivering-tickets: $dest exists and is not a git clone of the skill: move it aside, then rerun"
  } else {
    Write-Host "CLONE $repo ($ref) -> $dest"
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    git clone --quiet --depth 1 --branch $ref $repo $dest
    if ($LASTEXITCODE -ne 0) { throw 'delivering-tickets: git clone failed' }
  }

  $installArgs = @()
  if (-not $PlanOnly) { $installArgs += '--apply' }
  if ($ProjectScope) { $installArgs += @('--project', '--dir', $ProjectDir) }
  node (Join-Path $dest 'scripts\install.mjs') @installArgs
  if ($LASTEXITCODE -ne 0) { throw 'delivering-tickets: install.mjs failed' }

  $scope = if ($ProjectScope) { 'project' } else { 'global' }
  if ($PlanOnly) { Write-Host "DRY RUN ($scope): skill cloned or updated, nothing linked or installed. Rerun without -DryRun to apply." }
  else { Write-Host "DONE ($scope). Restart your agent session so it loads the skill." }
}

Install-DeliveringTickets -ProjectScope ($Project -or $env:DT_SCOPE -eq 'project') -ProjectDir $Dir -PlanOnly ([bool]$DryRun)
