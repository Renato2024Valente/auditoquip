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

- E-mail: `admin@escola.local`
- Senha: `Admin@123`

Depois altere a senha em **Configurações**.

Se esquecer a senha, execute `REDEFINIR_ADMIN.bat`. Ele redefinirá o administrador usando `ADMIN_EMAIL` e `ADMIN_PASSWORD` do arquivo `.env`, sem apagar equipamentos nem contagens.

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
