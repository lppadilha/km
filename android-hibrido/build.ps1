# Compila, verifica e prepara a distribuição sem publicar automaticamente.
$ErrorActionPreference='Stop'
$parent = Split-Path $PSScriptRoot
$key = if ($env:FIORINO_KEYSTORE) { $env:FIORINO_KEYSTORE } else { Join-Path $parent 'build/key.p12' }
$pass = if ($env:FIORINO_PASSWORD_FILE) { $env:FIORINO_PASSWORD_FILE } else { Join-Path $parent 'build/pass.txt' }
if (!(Test-Path -LiteralPath $key -PathType Leaf) -or !(Test-Path -LiteralPath $pass -PathType Leaf)) {
    throw 'Assinatura original ausente. Configure FIORINO_KEYSTORE e FIORINO_PASSWORD_FILE ou use build/key.p12 e build/pass.txt.'
}
$sdk = Join-Path $parent 'sdk'
if (!(Test-Path "$sdk/build-tools/35.0.0")) { $sdk = $env:ANDROID_HOME }
$env:ANDROID_HOME = $sdk
$jdk = if (Test-Path "$parent/sdk") { Get-ChildItem "$parent/sdk" -Directory -Filter 'jdk-17*' | Select-Object -First 1 }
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
if ($info[0] -notmatch "versionCode='(\d+)' versionName='([0-9.]+)'") { throw 'Versão inesperada.' }
$code = [int]$Matches[1]
$version = $Matches[2]
$previous = & "$tools/aapt.exe" dump badging "$site/Fiorino.apk"
if ($LASTEXITCODE -or $previous[0] -notmatch "versionCode='(\d+)'") { throw 'Falha ao ler versão anterior.' }
if ($code -lt [int]$Matches[1]) { throw 'O APK gerado é mais antigo que o publicado.' }
$index = Join-Path $site 'index.html'
$sw = Join-Path $site 'sw.js'
$html = [IO.File]::ReadAllText($index)
$worker = [IO.File]::ReadAllText($sw)
if ($html -notmatch 'id="apkVersion">Versão [0-9.]+') { throw 'Versão ausente no site.' }
$updated = $html -replace 'id="apkVersion">Versão [0-9.]+', ('id="apkVersion">Versão ' + $version)
if ($updated -cne $html) {
    if ($worker -notmatch "fiorino-dev-(\d+)") { throw 'Versão de cache ausente.' }
    $old = [int]$Matches[1]
    $new = $old + 1
    $worker = $worker.Replace("fiorino-dev-$old'", "fiorino-dev-$new'").Replace("fiorino-$old'", "fiorino-$new'")
    [IO.File]::WriteAllText($index,$updated)
    [IO.File]::WriteAllText($sw,$worker)
}
Copy-Item -LiteralPath $apk -Destination "$site/Fiorino.apk" -Force
$info[0]
Get-FileHash "$site/Fiorino.apk"
