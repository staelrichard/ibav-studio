# IBAV Studio — protótipo funcional v0.1

## Firebase (mesma conta Google do Music)
Recomendado: projeto Firebase separado para evitar alterações nas regras do Music. Ative Authentication > Email/senha e crie os usuários manualmente. Crie Firestore em modo produção. Publique firestore.rules SOMENTE no projeto novo. Cadastre um documento vazio em studioMembers com ID igual ao UID de cada usuário autorizado. Registre um aplicativo Web e copie sua configuração pública para config.js. Não coloque credenciais privadas no GitHub.

## Apps Script
Na mesma conta Google do Music, crie um projeto independente em script.google.com. Cole Code.gs. Em Configurações do projeto > Propriedades do script, adicione:
- FIREBASE_API_KEY: apiKey do Firebase Studio.
- ALLOWED_UIDS: array JSON de UIDs autorizados, exemplo ["uid1","uid2"].
- MUSIC_SHEET_ID: ID da planilha do repertório. Use uma cópia para os testes iniciais.
- MUSIC_TAB: nome exato da aba.
- COLUMN_MAP: JSON com cabeçalhos reais. Exemplo {"id":"ID","title":"Título","body":"Cifra","key":"Tom","video":"Vídeo","authors":"Intérprete"}. id/title/body/key obrigatórios. Outros campos opcionais: video, authors, bpm, meter, notes. IDs precisam ser únicos, estáveis e preenchidos. Cabeçalhos na primeira linha.
- ENABLE_WRITE: false inicialmente. Só mude para true na planilha de teste após verificar leitura.
Implantar > Nova implantação > Aplicativo da Web > Executar como eu > Quem tem acesso: Qualquer pessoa. O endpoint verifica token Firebase e UID; não é uma API aberta de dados. Copie a URL /exec para API em config.js. Autorize acesso à planilha. Teste o endpoint a partir do GitHub; redirecionamentos/CORS do Apps Script podem variar por conta e navegador.

## GitHub
Crie repositório ibav-studio. Envie index.html, style.css, app.js, config.js, manifest.json, sw.js e os dois PNGs para a raiz. Settings > Pages > Deploy from a branch > main / root. Abra a URL publicada. Adicione o domínio em Authentication > Settings > Authorized domains se necessário. Não publique Code.gs nem regras por necessidade operacional; mantenha-os como referência local.

## Teste
1. Entrar com dois usuários autorizados em dispositivos diferentes.
2. Buscar repertório, criar playlist de 1 a 10 músicas, abrir nos dois aparelhos.
3. Alterar cifra e salvar; conferir atualização remota. Editar a mesma música nos dois e conferir aviso de conflito. Não há fusão automática de texto.
4. Testar transposição de linhas exclusivamente de acordes, incluindo baixos invertidos; conferir alinhamento manualmente.
5. Criar autoral, editar, consultar histórico e restaurar, exportar usando impressão > salvar como PDF.
6. Ativar ENABLE_WRITE apenas na cópia; atualizar cifra oficial, conferir células e verificar proteção contra versão antiga.
7. Testar exclusão pelo criador e instalação PWA. No iPhone, Safari > Compartilhar > Adicionar à Tela de Início.

## Limitações desta entrega
Sincronização em tempo real após salvamento explícito, não a cada tecla. Conflitos são bloqueados por revisão; não há CRDT, presença ou salvamento automático. Vídeo abre externamente. PDF via impressão do navegador. Não há reordenação de playlist, publicação de autorais no repertório ou edição de nome após criação. Firestore tem limite de 1 MiB por documento; playlists grandes podem excedê-lo. Exclusão do projeto não remove subcoleção de histórico (limpeza administrativa necessária). Transposição não interpreta todos os formatos de cifra. O cache PWA não garante edição offline. Não foram realizados testes reais de Firebase, Apps Script, iOS ou integração Music. Não altere o repertório de produção antes de validar uma cópia. A trava Apps Script não protege contra gravações feitas por outro projeto ou diretamente na planilha durante a operação; a atualização de duas células não é atômica. Para produção, integrar com a API oficial do Music e implementar auditoria e backup.
