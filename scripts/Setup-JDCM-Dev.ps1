# ============================================================
# JD's Campaign Manager
# Development Environment Setup
# ============================================================

$ErrorActionPreference = "Continue"

$PSNativeCommandUseErrorActionPreference = $false

gh auth login --hostname github.com --git-protocol https --web

gh auth setup-git --hostname github.com

gh auth status

# Configuration
$DevelopmentPath = "C:\Development"
$RepositoryName = "jds-campaign-manager"
$RepositoryURL = "https://github.com/jeremyrobertdavison/jds-campaign-manager.git"
$ProjectPath = Join-Path $DevelopmentPath $RepositoryName

# Required applications
$Applications = @(
    "Git.Git"
    "OpenJS.NodeJS.LTS"
    "Microsoft.VisualStudioCode"
    "GitHub.cli"
)

# Recommended VS Code extensions
$Extensions = @(
    "dbaeumer.vscode-eslint"
    "esbenp.prettier-vscode"
    "EditorConfig.EditorConfig"
    "ms-vscode.PowerShell"
)

# Check for WinGet
if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    throw "WinGet is unavailable. Install Microsoft App Installer."
}

# Install required applications
foreach ($App in $Applications) {

    Write-Host "`nChecking $App..." -ForegroundColor Cyan

    winget list --id $App --exact --source winget `
        --accept-source-agreements | Out-Null

    if ($LASTEXITCODE -eq 0) {
        Write-Host "Already installed." -ForegroundColor Green
        continue
    }

    Write-Host "Installing $App..."

    winget install --id $App --exact --source winget `
        --silent `
        --no-upgrade `
        --accept-package-agreements `
        --accept-source-agreements

    if ($LASTEXITCODE -ne 0) {
        throw "Installation failed: $App"
    }
}

# Refresh the current PowerShell PATH
$MachinePath = [System.Environment]::GetEnvironmentVariable(
    "Path", "Machine"
)

$UserPath = [System.Environment]::GetEnvironmentVariable(
    "Path", "User"
)

$env:Path = (
    "$env:Path;$MachinePath;$UserPath" -split ";" |
    Where-Object { $_ } |
    Select-Object -Unique
) -join ";"

# Verify required commands
foreach ($Command in @("git", "node", "npm.cmd", "code", "gh")) {
    if (-not (Get-Command $Command -ErrorAction SilentlyContinue)) {
        throw "$Command unavailable. Restart PowerShell and rerun."
    }
}

# Authenticate with GitHub
Write-Host "`nChecking GitHub authentication..." -ForegroundColor Cyan

gh auth status --hostname github.com

if ($LASTEXITCODE -ne 0) {
    gh auth login --hostname github.com --git-protocol https --web

    if ($LASTEXITCODE -ne 0) {
        throw "GitHub authentication failed."
    }
}

gh auth setup-git --hostname github.com

if ($LASTEXITCODE -ne 0) {
    throw "Git credential configuration failed."
}

# Create development directory
New-Item -ItemType Directory `
    -Path $DevelopmentPath `
    -Force | Out-Null

# Clone repository if it does not exist
if (-not (Test-Path $ProjectPath)) {

    Write-Host "`nCloning repository..." -ForegroundColor Cyan

    git clone $RepositoryURL $ProjectPath

    if ($LASTEXITCODE -ne 0) {
        throw "Repository clone failed."
    }

}
elseif (-not (Test-Path (Join-Path $ProjectPath ".git"))) {
    throw "Project directory exists but is not a Git repository."
}

Set-Location $ProjectPath

# Verify repository origin
$Origin = git remote get-url origin

if ($LASTEXITCODE -ne 0 -or $Origin -ne $RepositoryURL) {
    throw "Existing repository origin does not match expected URL."
}

# Configure Git identity if missing
if (-not (git config user.name)) {
    $GitName = Read-Host "Enter your Git display name"
    git config --local user.name "$GitName"
}

if (-not (git config user.email)) {
    $GitEmail = Read-Host "Enter your GitHub commit email"
    git config --local user.email "$GitEmail"
}

# Safely update the repository
Write-Host "`nChecking repository status..." -ForegroundColor Cyan

$GitStatus = git status --porcelain

if ($LASTEXITCODE -ne 0) {
    throw "Unable to determine repository status."
}

if ($GitStatus) {

    Write-Warning "Local changes detected. Skipping automatic pull."

}
else {

    git pull --ff-only

    if ($LASTEXITCODE -ne 0) {
        throw "Automatic pull failed. Review repository status."
    }
}

# Install project dependencies
if (-not $GitStatus -and (Test-Path "package-lock.json")) {

    Write-Host "`nInstalling project dependencies..." -ForegroundColor Cyan

    npm.cmd ci

    if ($LASTEXITCODE -ne 0) {
        throw "Dependency installation failed."
    }

}
elseif (Test-Path "package.json") {
    Write-Warning "Automatic dependency installation skipped."
}

# Install VS Code extensions
foreach ($Extension in $Extensions) {

    Write-Host "`nChecking extension: $Extension"

    code --install-extension $Extension

    if ($LASTEXITCODE -ne 0) {
        Write-Warning "Extension installation failed: $Extension"
    }
}

# Display installed versions
Write-Host "`nDevelopment Environment" -ForegroundColor Cyan
Write-Host "========================================"

git --version
node --version
npm.cmd --version
gh --version
code --version

# Open project
Write-Host "`nSetup complete!" -ForegroundColor Green
Write-Host "Project location: $ProjectPath"

npm install --save-dev --save-exact vitest@latest

winget install --id Microsoft.PowerShell --exact

code .
