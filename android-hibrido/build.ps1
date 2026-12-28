$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$env:JAVA_HOME=(Get-ChildItem sdk -Directory -Filter 'jdk-17*'|Select-Object -First 1).FullName
$env:Path="$env:JAVA_HOME\bin;$PWD\sdk\android-15;$env:Path"
function Invoke-AndroidTool($program) {
 & $program @args
 if ($LASTEXITCODE -ne 0) {throw "$program falhou"}
}
$android='sdk/android-35/android.jar'
$w='build/twa'
$src='android-hibrido'
New-Item -ItemType Directory -Force $w,"$w/classes","$w/assets","pwa/.well-known" | Out-Null
if (!(Test-Path "$w/browser.aar")) {
 Invoke-AndroidTool curl.exe -fsSL https://dl.google.com/dl/android/maven2/androidx/browser/browser/1.8.0/browser-1.8.0.aar -o "$w/browser.aar"
}
if ((Get-FileHash "$w/browser.aar").Hash -ne '2D6167B33BF6A064C37501501543702349E850AC62C732D1EFA4E71063675456') {throw 'AndroidX Browser inesperado'}
Invoke-AndroidTool tar.exe -xf "$w/browser.aar" -C $w classes.jar
Invoke-AndroidTool tar.exe -xf "$w/classes.jar" -C "$w/classes" android/support/customtabs
Copy-Item "$src/LICENSE-AndroidX.txt" "$w/assets/LICENSE-AndroidX.txt" -Force
Invoke-AndroidTool aapt2.exe compile --dir "$src/res" -o "$w/res.zip"
Invoke-AndroidTool aapt2.exe link -I $android --manifest "$src/AndroidManifest.xml" -A "$w/assets" -o "$w/base.apk" "$w/res.zip"
Invoke-AndroidTool javac.exe -encoding UTF-8 --release 8 -classpath "$android;$w/classes.jar" -d "$w/classes" "$src/src/Main.java"
Invoke-AndroidTool jar.exe cf "$w/code.jar" -C "$w/classes" .
Invoke-AndroidTool java.exe -cp sdk/android-15/lib/d8.jar com.android.tools.r8.D8 --min-api 28 --lib $android --output $w "$w/code.jar"
Invoke-AndroidTool jar.exe uf "$w/base.apk" -C $w classes.dex
Invoke-AndroidTool zipalign.exe -f 4 "$w/base.apk" "$w/aligned.apk"
Invoke-AndroidTool java.exe -jar sdk/android-15/lib/apksigner.jar sign --ks build/key.p12 --ks-pass file:build/pass.txt --v4-signing-enabled false --out "$w/Fiorino.apk" "$w/aligned.apk"
$report=Invoke-AndroidTool java.exe -jar sdk/android-15/lib/apksigner.jar verify --verbose --print-certs "$w/Fiorino.apk"
$report | Select-Object -First 10
$cert=($report | Select-String 'certificate SHA-256 digest: ([a-f0-9]+)').Matches.Groups[1].Value.ToUpper()
if ($cert.Length -ne 64) {throw 'Certificado ausente'}
$pin=$cert -replace '(..)(?=.)','$1:'
$statement=@{relation=@('delegate_permission/common.handle_all_urls');target=@{namespace='android_app';package_name='br.local.fiorino.hibrido';sha256_cert_fingerprints=@($pin)}}
ConvertTo-Json -InputObject @($statement) -Depth 5 | Set-Content pwa/.well-known/assetlinks.json -Encoding ascii
Copy-Item "$w/Fiorino.apk" pwa/Fiorino.apk -Force
Invoke-AndroidTool aapt.exe dump badging pwa/Fiorino.apk | Select-String 'package:|uses-permission|launchable-activity|sdkVersion|targetSdkVersion'
