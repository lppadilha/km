# Compila, verifica e prepara a distribuição sem publicar automaticamente.
$ErrorActionPreference='Stop'
$parent = Split-Path $PSScriptRoot
$sdk = Join-Path $parent 'sdk'
if (!(Test-Path "$sdk/build-tools/35.0.0")) { $sdk = $env:ANDROID_HOME }
$jdk = Get-ChildItem "$parent/sdk" -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($jdk) { $env:JAVA_HOME = $jdk.FullName }
if (!$env:JAVA_HOME -or !$sdk) { throw 'Configure JAVA_HOME e ANDROID_HOME.' }
$site = if (Test-Path "$parent/pwa/.well-known/assetlinks.json") { "$parent/pwa" } else { $parent }
$tools = Join-Path $sdk 'build-tools/35.0.0'
& "$PSScriptRoot/gradlew.bat" -p $PSScriptRoot :app:assembleRelease :app:lintRelease --console=plain
if ($LASTEXITCODE) { throw 'Falha no Gradle.' }
$apk = "$PSScriptRoot/app/build/outputs/apk/release/app-release.apk"
$result = & "$env:JAVA_HOME/bin/java.exe" -jar "$tools/lib/apksigner.jar" verify --print-certs $apk
if ($LASTEXITCODE) { throw 'Assinatura inválida.' }
$hash = ($result | Select-String 'Signer #1 certificate SHA-256 digest: ([a-f0-9]+)').Matches.Groups[1].Value
$links = Get-Content -Raw "$site/.well-known/assetlinks.json" | ConvertFrom-Json
$expected = $links[0].target
if (!$hash -or $hash -ne $expected.sha256_cert_fingerprints[0].Replace(':','')) { throw 'Certificado diferente do APK original.' }
$info = & "$tools/aapt.exe" dump badging $apk
if ($LASTEXITCODE -or !$info[0].StartsWith("package: name='$($expected.package_name)'")) { throw 'Pacote incompatível.' }
foreach ($kind in 'COARSE','FINE','BACKGROUND') {
    if (!($info -match "android\.permission\.ACCESS_${kind}_LOCATION'")) { throw "Permissão ausente $kind" }
}
Copy-Item -LiteralPath $apk -Destination "$site/Fiorino.apk" -Force
$info[0]
Get-FileHash "$site/Fiorino.apk"
