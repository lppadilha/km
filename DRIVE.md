# Como ativar o backup no Google Drive

O login precisa da função api/drive.js na Vercel. O servidor estático local não executa essa função. Não salve credenciais no repositório ou no código do navegador.

## Configuração inicial

1. Crie ou selecione um projeto no [Google Cloud](https://console.cloud.google.com/). Ative a [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) e a [Google Picker API](https://console.cloud.google.com/apis/library/picker.googleapis.com) no mesmo projeto.
2. No Google Auth Platform, configure o nome do app, os contatos e o público. Em acesso a dados, use apenas https://www.googleapis.com/auth/drive.file. Se estiver em teste externo, inclua o e-mail que fará o login. Nesse modo a autorização do Drive expira em sete dias. Para uso contínuo, configure a publicação em produção.
3. Em [Clientes](https://console.cloud.google.com/auth/clients), crie um cliente OAuth do tipo Aplicativo da Web. Considerando o domínio atual, use os valores abaixo. Se o domínio mudar, substitua-o em todas as configurações.
   - Origem JavaScript autorizada — https://km-one-teal.vercel.app
   - URI de redirecionamento autorizado — https://km-one-teal.vercel.app/api/drive
4. Em [Credenciais](https://console.cloud.google.com/apis/credentials), crie uma chave de API para o Picker. Restrinja a chave a sites, permita https://km-one-teal.vercel.app/* e limite o uso à Google Picker API. Essa chave é usada no navegador.
5. Na Vercel, abra o projeto km, Settings → Environment Variables. Cadastre na produção e faça um novo deploy.

| Variável | Valor |
| --- | --- |
| APP_ORIGIN | https://km-one-teal.vercel.app sem barra no fim |
| GOOGLE_CLIENT_ID | ID do cliente OAuth Web |
| GOOGLE_CLIENT_SECRET | Segredo do cliente OAuth, marcado como sensível na Vercel |
| GOOGLE_PICKER_KEY | Chave restrita do Picker |

Use a URL de produção para entrar. O segredo fica no servidor. O navegador recebe uma autorização temporária e um cookie HttpOnly protegido para renovação. Desconectar encerra a sessão neste navegador. Para revogar o acesso na conta, use [Conexões do Google](https://myaccount.google.com/connections).

## Uso e conferência

Crie uma pasta privada no Drive. Em Configurações, conecte a conta, selecione a pasta e confirme. A primeira sincronização inclui o histórico real existente e pode usar bastante internet se houver fotos. Cada dia tem um arquivo Fiorino-AAAA-MM-DD.json com as rotas e fotos da data de saída. Cada envio atualiza o arquivo diário inteiro. Os arquivos antigos por rota continuam disponíveis e podem ser restaurados sem duplicar rotas. A pasta não deve ser compartilhada com pessoas sem autorização.

Enquanto estiver offline, mantenha os dados do site. O aplicativo tenta novamente ao abrir, voltar à tela, recuperar a conexão e periodicamente enquanto visível. Confira o status nas configurações e a presença dos arquivos no Drive antes de apagar qualquer dado. Não há garantia de envio com o app fechado. O app não monitora exclusões manuais de arquivos já enviados.

Para recuperar em outro aparelho, abra o mesmo endereço, use a mesma conta e selecione a mesma pasta. Toque em Restaurar desta pasta e confirme. O app importa as rotas ausentes, preserva as existentes e requer que não haja rota ou rascunho em andamento no aparelho. A identificação usa horário e km de saída. Use uma pasta por diário. Tema, credenciais e dados fictícios não fazem parte do backup.

Referências — [OAuth Web](https://developers.google.com/identity/protocols/oauth2/web-server), [validade da autorização](https://developers.google.com/identity/protocols/oauth2#expiration), [Google Picker](https://developers.google.com/workspace/drive/picker/guides/overview), [envio de arquivos](https://developers.google.com/workspace/drive/api/guides/manage-uploads).
