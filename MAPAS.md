# Localização de clientes

## Ativar o mapa e a busca

1. No [Google Cloud Console](https://console.cloud.google.com/), selecione o projeto da empresa. Confira a conta de faturamento, os preços e os limites antes de ativar os serviços.
2. Ative [Maps JavaScript API](https://console.cloud.google.com/apis/library/maps-backend.googleapis.com) e [Geocoding API](https://console.cloud.google.com/apis/library/geocoding-backend.googleapis.com).
3. Em [Credenciais](https://console.cloud.google.com/apis/credentials), crie uma chave própria para o mapa. Em restrições de aplicativo, escolha Sites. Autorize apenas https://km-one-teal.vercel.app/* e outros domínios de produção que você controlar. Em restrições de API, autorize somente Maps JavaScript API e Geocoding API. Para desenvolvimento, use outra chave restrita à origem local.
4. No projeto km da Vercel, vá a Settings → Environment Variables. Crie GOOGLE_MAPS_BROWSER_KEY com a chave restrita no ambiente de produção. Faça um novo deploy. O navegador recebe essa chave pública pelo endpoint /api/maps. Nunca use o segredo OAuth ou a chave do Drive nesse campo.
5. Reabra o aplicativo em produção. Em Clientes, escolha um nome, pesquise a rua, o número e a cidade, toque no resultado e ajuste o ponto na entrada correta. Salve e abra o cliente novamente para conferir o pin. Uma consulta de endereço e uma abertura de mapa podem gerar cobranças. Defina cotas de uso no Google Cloud.

## Dados e recuperação

As localizações são salvas no IndexedDB deste navegador. O modo teste tem uma lista separada. O backup diário no Drive continua cobrindo rotas e fotos, sem o cadastro de localizações. A busca de endereços consulta o Google apenas quando você envia o formulário. Sem o mapa, é possível usar as coordenadas ou o GPS, se disponível e autorizado.

O código anterior está na [branch de recuperação](https://github.com/lppadilha/km/tree/backup/antes-dos-mapas-af985c0). Para voltar, publique novamente o deploy correspondente ao commit af985c0 na Vercel. Mantenha a mesma origem e não limpe os dados do navegador. A cópia do código não inclui credenciais, fotos ou o banco local.

[Serviço de geocodificação](https://developers.google.com/maps/documentation/javascript/geocoding) · [Segurança das chaves](https://developers.google.com/maps/api-security-best-practices)
