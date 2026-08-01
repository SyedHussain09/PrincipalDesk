param(
  [Parameter(Mandatory = $true)]
  [string]$ApkPath,
  [Parameter(Mandatory = $true)]
  [string]$ExpectedCertificateSha256,
  [Parameter(Mandatory = $true)]
  [string]$ExpectedVersion,
  [Parameter(Mandatory = $true)]
  [int]$ExpectedVersionCode,
  [string]$ExpectedApplicationId = "pk.principaldesk.app"
)

$resolvedApk = Resolve-Path -LiteralPath $ApkPath -ErrorAction Stop
$apksigner = Get-Command apksigner -ErrorAction SilentlyContinue
$apkanalyzer = Get-Command apkanalyzer -ErrorAction SilentlyContinue
if (-not $apksigner -or -not $apkanalyzer) {
  throw "apksigner and apkanalyzer are required from the approved Android SDK."
}

$signatureOutput = & $apksigner.Source verify --verbose --print-certs $resolvedApk.Path 2>&1
if ($LASTEXITCODE -ne 0) {
  $signatureOutput | Write-Host
  throw "APK signature verification failed."
}

$certificateLine = $signatureOutput |
  Where-Object { $_ -match "Signer #1 certificate SHA-256 digest:" } |
  Select-Object -First 1
if (-not $certificateLine) {
  throw "APK certificate SHA-256 was not reported."
}

$actualCertificate = (($certificateLine -split ":", 2)[1] -replace ":", "").Trim().ToLowerInvariant()
$expectedCertificate = ($ExpectedCertificateSha256 -replace ":", "").Trim().ToLowerInvariant()
if ($actualCertificate -ne $expectedCertificate) {
  throw "APK signing certificate does not match the approved PrincipalDesk certificate."
}

$actualApplicationId = (& $apkanalyzer.Source manifest application-id $resolvedApk.Path).Trim()
$actualVersion = (& $apkanalyzer.Source manifest version-name $resolvedApk.Path).Trim()
$actualVersionCode = [int](& $apkanalyzer.Source manifest version-code $resolvedApk.Path).Trim()

if ($actualApplicationId -ne $ExpectedApplicationId) {
  throw "APK application ID is $actualApplicationId, expected $ExpectedApplicationId."
}
if ($actualVersion -ne $ExpectedVersion) {
  throw "APK version is $actualVersion, expected $ExpectedVersion."
}
if ($actualVersionCode -ne $ExpectedVersionCode) {
  throw "APK version code is $actualVersionCode, expected $ExpectedVersionCode."
}

$artifactHash = (Get-FileHash -LiteralPath $resolvedApk.Path -Algorithm SHA256).Hash.ToLowerInvariant()
[pscustomobject]@{
  ApkPath = $resolvedApk.Path
  ApplicationId = $actualApplicationId
  Version = $actualVersion
  VersionCode = $actualVersionCode
  SigningCertificateSha256 = $actualCertificate
  ArtifactSha256 = $artifactHash
  SizeBytes = (Get-Item -LiteralPath $resolvedApk.Path).Length
}
