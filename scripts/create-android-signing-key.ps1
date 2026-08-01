param(
  [Parameter(Mandatory = $true)]
  [string]$KeyStorePath,
  [string]$Alias = "principaldesk-release"
)

$keytool = Get-Command keytool -ErrorAction SilentlyContinue
if (-not $keytool) {
  throw "keytool is unavailable. Install the approved Java/Android toolchain first."
}

$repositoryRoot = [System.IO.Path]::GetFullPath((Resolve-Path "$PSScriptRoot\..").Path)
$absoluteKeyStore = [System.IO.Path]::GetFullPath($KeyStorePath)
if ($absoluteKeyStore.StartsWith($repositoryRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "The production signing key must be stored outside the repository."
}
if (Test-Path -LiteralPath $absoluteKeyStore) {
  throw "The requested signing-key file already exists. It will not be overwritten."
}

$parent = Split-Path -Parent $absoluteKeyStore
if (-not (Test-Path -LiteralPath $parent)) {
  New-Item -ItemType Directory -Path $parent | Out-Null
}

Write-Host "Java will request the new signing password interactively."
Write-Host "Use a strong unique password and store it in the owner-controlled password manager."

& $keytool.Source `
  -genkeypair `
  -v `
  -keystore $absoluteKeyStore `
  -storetype PKCS12 `
  -alias $Alias `
  -keyalg RSA `
  -keysize 4096 `
  -validity 10000 `
  -dname "CN=PrincipalDesk, OU=Software, O=PrincipalDesk, L=Gujranwala, ST=Punjab, C=PK"

if ($LASTEXITCODE -ne 0) {
  throw "Android signing-key generation failed."
}

Write-Host "PrincipalDesk production signing key created at the protected external location."
Write-Host "Create two encrypted backups before signing the first customer release."
