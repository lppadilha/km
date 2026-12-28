# Diário da Fiorino para Android

Abra a pasta **android-hibrido** em File → Open no Android Studio. A raiz desse projeto é a pasta que contém settings.gradle. O módulo Android é app. Use o JDK 17 ou outro JDK compatível com Gradle 8.11.1 e instale o Android SDK 35 e Build Tools 35.0.0. O Android Studio cria local.properties com o caminho local do SDK. Esse arquivo não vai ao GitHub.

## Estrutura

- app/src/main/java/br/local/fiorino/hibrido/Main.java inicializa a sessão AndroidX Browser e abre o domínio verificado. Em navegadores sem suporte, o aplicativo usa uma aba de navegador.
- app/src/main/AndroidManifest.xml define a atividade de entrada e as permissões. A versão 1.2.0 solicita localização precisa, localização em segundo plano e notificações quando o usuário ativa a cerca.
- app/src/main/res guarda o nome do aplicativo, domínio e ícones.
- app/build.gradle define pacote, versões, variantes e assinatura.
- gradlew e gradlew.bat executam o Gradle do projeto com verificação de integridade da distribuição.
- A interface, o modo offline, o login no Drive e os dados do diário continuam no navegador por meio da Trusted Web Activity. As mudanças no site continuam pela Vercel. Uma função Android nova exige outra compilação. O código Java não acessa diretamente o IndexedDB do navegador.

## Executar e assinar

Para testes, selecione a variante debug e clique em Run. O pacote de teste termina em .debug e o ícone aparece como Fiorino · Teste. O domínio publicado valida o certificado de produção, portanto uma barra do navegador pode aparecer no debug. **O perfil do navegador pode compartilhar dados entre os dois aplicativos.** Use o modo teste para registros fictícios.

Para atualizar a instalação existente, use a variante release com o mesmo certificado. O identificador é br.local.fiorino.hibrido. O versionCode atual é 2. Aumente esse número e versionName nas próximas atualizações nativas.

O projeto local procura a chave em ../build/key.p12 e a senha em ../build/pass.txt, fora da pasta do Android Studio. Em outra máquina, configure FIORINO_KEYSTORE e FIORINO_PASSWORD_FILE com os caminhos absolutos dos arquivos originais. Mantenha cópias seguras separadas. Não crie uma chave substituta e nunca publique esses arquivos ou as senhas.

No Windows, dentro de android-hibrido, execute:

```powershell
.\gradlew.bat :app:assembleDebug
.\gradlew.bat :app:assembleRelease :app:lintRelease
```

A saída assinada é app/build/outputs/apk/release/app-release.apk. O script build.ps1 compila release e valida o pacote, as permissões e a assinatura contra .well-known/assetlinks.json antes de copiar para Fiorino.apk. Ele aceita a estrutura local com pwa/ ou um clone com o site na raiz. Exige JAVA_HOME e ANDROID_HOME ou a pasta sdk da máquina original. Não faz publicação automática.

## Atualização e verificação

Publique o APK assinado e atualize o número exibido no index.html e a versão de cache em sw.js. A pasta android-hibrido fica fora do deploy por meio de .vercelignore. O site de produção é https://km-one-teal.vercel.app. Para instalar uma atualização manual, abra o site no navegador e use Configurações → Baixar APK. Instale sobre a versão anterior. Não limpe os dados do navegador.

Abra com internet, confira histórico e Drive no mesmo perfil de navegador e, depois de pronto, teste a abertura offline. Uma troca de navegador ou perfil pode exigir reconectar o Drive e restaurar os registros.

A versão anterior está na [branch de recuperação](https://github.com/lppadilha/km/tree/backup/antes-android-studio-715ed94). Para reverter o código Android sem desinstalar, gere outra release com versionCode maior e a mesma chave. A branch não contém a chave, credenciais nem dados pessoais do diário.

## Retorno à loja

O APK de produção fornece um identificador aleatório pelo fragmento da URL. O site o remove e o guarda na sessão para direcionar os comandos ao pacote Android. A loja fica no armazenamento local do site, fora do backup do Drive. O mapa usa Leaflet, OpenStreetMap e pesquisa manual por Nominatim. Não há cache offline dos mapas.

O teste de notificação confere as permissões. Ao iniciar uma rota real pelo APK, confirme a mensagem de cerca ativa. O Google Play Services detecta a saída e a próxima entrada. A notificação abre o diário para registrar a chegada manualmente. Finalizar ou cancelar no APK remove a cerca. Ela expira em 24 horas. Após reiniciar o aparelho ou perder a localização, use Reativar cerca desta rota. O navegador sozinho não controla o registro nativo.

Para validar, marque a posição atual, use 150 m, habilite as permissões e teste o aviso. Inicie uma rota, saia bem além do círculo por vários minutos e retorne com a tela bloqueada. Confira a notificação e finalize pelo APK. Uma entrada sem saída prévia não deve avisar.
