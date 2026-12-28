# Diário da Fiorino no Android

Este pacote é uma Trusted Web Activity. Ele usa o navegador compatível do aparelho para abrir https://km-one-teal.vercel.app/ na mesma origem do diário web. O site é responsável pela interface, armazenamento, fotos, Excel e integração com o Drive. O pacote não contém dados de clientes, chaves privadas, credenciais do Google ou rastreamento de localização.

## Instalar e conferir

1. Abra o site no Android 9 ou posterior, atualize a página e entre em Configurações → Aplicativo Android → Baixar APK.
2. Abra o arquivo e confirme a instalação do Diário da Fiorino. Se o Android solicitar, permita a instalação por essa origem somente se reconhecer o arquivo e o site. Depois, a permissão pode ser retirada.
3. Abra pela primeira vez com internet e um navegador atualizado compatível com Trusted Web Activities, como o Chrome. Aguarde o indicador Pronto offline antes de testar sem conexão. Um navegador sem suporte ou com a verificação do domínio pendente pode mostrar uma barra de navegação.
4. Confira as rotas e a nuvem. Os dados locais dependem do perfil do navegador. Se o perfil for diferente, conecte o Drive, escolha a mesma pasta privada e restaure os registros no aparelho sem rascunho aberto. Não limpe os dados do site nem desinstale o PWA marcando a exclusão dos dados.
5. Para conferir o funcionamento, abra novamente em modo avião, veja o histórico e teste uma rota no modo teste. Volte ao modo normal antes de conferir o backup real. As rotas de teste não vão para o Drive.

## Manutenção

O identificador br.local.fiorino.hibrido é independente do aplicativo Android original br.local.fiorino. Não há importação do banco daquele APK. Atualizações do site são publicadas pela Vercel e podem ser aplicadas nas configurações quando houver uma versão pendente. Alterações nativas exigem gerar outro pacote, aumentar versionCode e versionName, atualizar o texto do site e assinar com a mesma chave. Nunca envie a chave de assinatura ou sua senha ao repositório. Conserve uma cópia segura separada.

No ambiente Windows do projeto, execute pwsh -File android-hibrido/build.ps1 na raiz com sdk, build/key.p12 e build/pass.txt disponíveis. A compilação usa JDK 17, Android SDK 35, Build Tools e os contratos de Custom Tabs do AndroidX Browser 1.8.0 sob licença Apache 2.0. O script gera pwa/Fiorino.apk e pwa/.well-known/assetlinks.json. Para uma cópia do repositório web, restaure os arquivos do site em pwa/ antes de executar. Publique o conteúdo de pwa/ na raiz do site. O domínio deve coincidir com o manifest Android, os recursos, Main.java e APP_ORIGIN. Não configure redirecionamento de /.well-known/assetlinks.json.

Documentação oficial sobre [Trusted Web Activities](https://developer.chrome.com/docs/android/trusted-web-activity/overview) e [Digital Asset Links](https://developers.google.com/digital-asset-links/v1/getting-started).
