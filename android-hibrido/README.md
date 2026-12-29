# Diário da Fiorino para Android

Abra a pasta **android-hibrido** em File → Open no Android Studio. A raiz desse projeto é a pasta que contém settings.gradle. O módulo Android é app. Use o JDK 17 ou outro JDK compatível com Gradle 8.11.1 e instale o Android SDK 35 e Build Tools 35.0.0. O Android Studio cria local.properties com o caminho local do SDK. Esse arquivo não vai ao GitHub.

## Estrutura

- app/src/release/java/br/local/fiorino/hibrido/Main.java inicializa a sessão AndroidX Browser e abre o domínio verificado. Em navegadores sem suporte, o aplicativo usa uma aba de navegador.
- app/src/main/AndroidManifest.xml inclui as permissões de localização da cerca virtual e de notificações.
- app/src/main/res guarda o nome do aplicativo, domínio e ícones.
- app/build.gradle define pacote, versões, variantes e assinatura.
- gradlew e gradlew.bat executam o Gradle do projeto com verificação de integridade da distribuição.
- A interface, o modo offline e o login no Drive continuam na Trusted Web Activity. O diário real também fica no Room do aplicativo. As mudanças no site continuam pela Vercel. Uma função Android nova exige outra compilação. O código Java não acessa diretamente o IndexedDB do navegador.

## Executar e assinar

A variante debug usa uma WebView local, com pacote terminado em .debug e dados separados. Os registros de teste não migram automaticamente para o aplicativo principal.

O código da versão 1.6.3 usa br.local.fiorino.hibrido e versionCode 14. O APK de distribuição só muda após a compilação assinada. Para atualizar o aplicativo instalado, use o certificado original.

O projeto local procura a chave em ../build/key.p12 e a senha em ../build/pass.txt, fora da pasta do Android Studio. Em outra máquina, configure FIORINO_KEYSTORE e FIORINO_PASSWORD_FILE com os caminhos absolutos dos arquivos originais. Mantenha cópias seguras separadas. Não crie uma chave substituta e nunca publique esses arquivos ou as senhas.

No Windows, abra o PowerShell na raiz do clone atualizado. Com os arquivos de assinatura originais disponíveis, execute

```powershell
.\android-hibrido\build.ps1

```

A saída assinada é app/build/outputs/apk/release/app-release.apk. O script build.ps1 compila release e valida o pacote, as permissões e a assinatura contra .well-known/assetlinks.json antes de copiar para Fiorino.apk. Ele aceita a estrutura local com pwa/ ou um clone com o site na raiz. Exige JAVA_HOME e ANDROID_HOME ou a pasta sdk da máquina original. Não faz publicação automática.

## Atualização e verificação

O script atualiza index.html e sw.js quando a versão muda. Publique esses arquivos junto com Fiorino.apk após a verificação. A pasta android-hibrido fica fora do deploy por meio de .vercelignore. O site de produção é https://km-one-teal.vercel.app. Para instalar uma atualização manual, abra o site no navegador e use Configurações → Baixar APK. Instale sobre a versão anterior. Não limpe os dados do navegador.

Abra com internet, confira histórico e Drive no mesmo perfil de navegador e, depois de pronto, teste a abertura offline. Uma troca de navegador ou perfil pode exigir reconectar o Drive e restaurar os registros.

A versão anterior está na [branch de recuperação](https://github.com/lppadilha/km/tree/backup/antes-android-studio-715ed94). Para reverter o código Android sem desinstalar, gere outra release com versionCode maior e a mesma chave. A branch não contém a chave, credenciais nem dados pessoais do diário.

## Integração Android 1.4.0

O navegador precisa oferecer postMessage para Trusted Web Activity e validar a relação use_as_origin do domínio da Vercel. Abra o APK assinado com internet na primeira vez e confira o estado em Configurações → Diário no Android. O navegador comum mantém o IndexedDB. A versão debug tem identificador diferente e não está associada ao domínio de produção.

O IndexedDB recebe primeiro cada alteração. O Room armazena uma revisão completa do diário, inclusive clientes, lixeira, rota atual e fotos divididas em blocos. O commit transacional confere a revisão e a quantidade de blocos de cada imagem. A revisão anterior permanece disponível em caso de falha. Ao abrir, a interface recupera o diário do Android quando o navegador está vazio ou atrasado. O modo teste não envia rotas para o banco nativo. O Drive continua separado.

A câmera CameraX requer autorização durante o uso. Teste o aviso nativo e ative Notificar rota aberta. Os alarmes usam horários locais e podem atrasar. O encerramento da rota cancela o alarme. Sem comunicação com o Android, a interface mantém os dados locais até a próxima sincronização. Evite alternar entre versões do diário durante uma rota.

Execute gradlew.bat :app:testDebugUnitTest para testar o banco e o alarme com Robolectric. Em aparelho físico, confira a câmera traseira, permissão negada, vibração, aviso com a tela bloqueada, ação de retorno e reinício do aparelho.
