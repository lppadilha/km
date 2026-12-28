document.getElementById('drivePanel').hidden=true
document.getElementById('cloud').style.display='none'
document.getElementById('androidInstall').hidden=true
document.getElementById('storePermissions').textContent='Autorizar localização e avisos'
document.getElementById('storePermissions').insertAdjacentHTML('beforebegin','<small>Para receber o aviso com a tela bloqueada, permita notificações, localização precisa e acesso o tempo todo. A cerca só é ativada em rotas reais.</small>')
