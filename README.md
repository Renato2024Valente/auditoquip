# AuditaEquip Bicudo — Node.js + MongoDB

Sistema completo para inventário, contagem física e auditoria de equipamentos da **EE Monsenhor Bicudo**.

## Áreas criadas automaticamente

Na primeira inicialização, o programa cria:

1. **INFO 01**
   - Carrinho 01
   - Carrinho 02
   - Computadores desktop
2. **Laboratório**
   - Carrinho do Laboratório
3. **Sala Maker**
   - Carrinho da Sala Maker
4. **Sala de Informática**
   - Computadores desktop
5. **Sala de Leitura**
   - Carrinho Positivo do Técnico

As quantidades esperadas começam em zero. Depois do login, abra **Inventário**, edite cada grupo e coloque a quantidade oficial existente.

## Recursos

- Login com senha criptografada.
- Dashboard por área e quantidade esperada.
- Cadastro e edição de áreas, carrinhos e grupos de equipamentos.
- Página específica de contagem física.
- Esperado, encontrado, faltando, sobrando, danificado e em manutenção.
- Contagens em andamento ou concluídas.
- Relatório detalhado para imprimir ou salvar em PDF.
- Assinatura eletrônica desenhada com mouse ou dedo, com nome, data e hora.
- Selo ilustrado **Carrinho auditado** no relatório assinado.
- Remoção automática da assinatura se a contagem for editada, exigindo nova confirmação.
- Acesso separado e somente para consulta do perfil **Gestor**.
- Confirmação automática quando o gestor abre um relatório, com nome, data, hora e quantidade de visualizações.
- Aviso no painel do auditor e atualização automática a cada 15 segundos.
- Impressão A4 ajustada, sem barra horizontal ou colunas cortadas.
- Exportação do inventário em CSV para Excel.
- Backup geral em JSON.
- Histórico de criação, edição e exclusão.
- Interface responsiva para computador, tablet e celular.
- Acesso por outros computadores da mesma rede.

## Instalação rápida no Windows

### 1. Programas necessários

- Node.js 20 ou superior.
- MongoDB Community Server instalado como serviço do Windows.
- Google Chrome ou Microsoft Edge.

### 2. Configurar

1. Extraia o ZIP para uma pasta permanente, por exemplo `C:\AuditaEquip`.
2. Dê dois cliques em `CONFIGURAR.bat`.
3. O arquivo `.env` abrirá no Bloco de Notas.
4. O instalador gera uma chave secreta automaticamente. Confira o e-mail e troque principalmente a senha:

```env
ADMIN_PASSWORD=uma_senha_forte_para_entrar_no_site
```

5. Salve e feche o Bloco de Notas.
6. Aguarde o `npm install` terminar.

### 3. Abrir o programa

Dê dois cliques em `ABRIR_AUDITAEQUIP.bat`.

Endereço:

```text
http://localhost:3000
```

Login inicial, caso não tenha alterado o `.env`:

- Auditor/administrador: `admin@escola.local` / `Admin@123`
- Gestor: `gestor@escola.local` / `Gestor@123`

Depois altere as duas senhas em **Configurações**, entrando separadamente em cada conta.

## Confirmação automática da gestão

1. O auditor conclui e assina a contagem com a conta de administrador/auditor.
2. O gestor entra em outro computador, outro navegador ou janela anônima usando a conta `GESTOR`.
3. O gestor abre **Auditorias** e clica em **Relatório**.
4. O MongoDB registra automaticamente quem abriu, a data, a hora e quantas vezes o relatório foi visualizado.
5. Em até 15 segundos, o auditor recebe um aviso verde no próprio painel.

O gestor não pode editar nem excluir inventário e contagens. Se uma contagem assinada ou já visualizada for editada, as confirmações antigas são removidas e uma nova assinatura e visualização serão exigidas.

Se esquecer a senha, execute `REDEFINIR_ADMIN.bat` ou `REDEFINIR_GESTOR.bat`. Eles usam os dados do arquivo `.env` sem apagar equipamentos nem contagens.

## Testar o MongoDB

Execute `TESTAR_MONGODB.bat`. O resultado correto é:

```text
MongoDB respondendo na porta 27017.
```

O banco `auditaequip_bicudo` e as coleções serão criados automaticamente. Não é necessário criar tabelas manualmente.

## Acesso em outros computadores

No computador-servidor:

```bat
ipconfig
```

Procure o **Endereço IPv4**, por exemplo `192.168.0.50`. Nos outros computadores, abra:

```text
http://192.168.0.50:3000
```

Todos devem estar na mesma rede. Autorize o Node.js no Firewall apenas para redes privadas. Não abra a porta `27017` do MongoDB para a rede; somente o Node.js deve acessar o banco.

## MongoDB Atlas

Se preferir o banco na nuvem, substitua no `.env`:

```env
MONGODB_URI=mongodb+srv://USUARIO:SENHA@SEU-CLUSTER.mongodb.net/auditaequip_bicudo?retryWrites=true&w=majority
```

No Atlas, cadastre o IP permitido em **Network Access** e crie o usuário em **Database Access**. Nunca coloque a conexão do MongoDB dentro de `public/app.js` ou `index.html`.

## Segurança e backup

- Não envie o arquivo `.env` para GitHub, WhatsApp ou hospedagem pública.
- Troque a senha inicial e o `JWT_SECRET`.
- Use o botão **Baixar backup completo** regularmente.
- Mantenha o computador-servidor protegido por senha.
- Para acesso pela internet, utilize HTTPS e MongoDB Atlas ou uma hospedagem segura.

## Publicação em hospedagem Node.js

O projeto também inclui `Dockerfile` e `Procfile`. Na hospedagem, configure as mesmas variáveis do `.env`, principalmente `MONGODB_URI` com a conexão do MongoDB Atlas, `JWT_SECRET`, `ADMIN_EMAIL` e `ADMIN_PASSWORD`. O comando de inicialização é `npm start`.
