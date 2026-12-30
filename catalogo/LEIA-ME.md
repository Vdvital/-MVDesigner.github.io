# Catálogo Online

Sistema de catálogos com painel de administrador, painel do cliente e catálogo público. Funciona no GitHub Pages, sem servidor próprio.

| Página | Para quem | O que faz |
| --- | --- | --- |
| `catalogo/index.html` | Todos | Login |
| `catalogo/admin.html` | Administrador | Cria usuários (só o admin), define o tempo de acesso, renova, bloqueia, troca senha e exclui |
| `catalogo/painel.html` | Cliente | Capa, dados da loja, importar/exportar Excel, fotos do Google Drive, editar produtos |
| `catalogo/loja.html?loja=endereco` | Compradores | Catálogo público com abas Produtos/Categorias, busca, promoções com selo pulsante e carrinho que envia o pedido pelo WhatsApp |

## Testar agora (modo local)

Abra `catalogo/index.html` e entre com `admin@catalogo.com` / `admin123`.
No modo local, os dados ficam **apenas no navegador** em que foram criados. Use para testar; para clientes reais, ative o Firebase.

## Tempo de acesso

- Ao criar o usuário, o admin escolhe 7, 30, 90 dias, 6 meses, 1 ano, sem limite, ou uma data final.
- No painel, **Tempo** adiciona dias (a partir do vencimento atual) ou define outra data.
- Vencido ou bloqueado: o cliente não entra, não consegue salvar e o catálogo público mostra "temporariamente fora do ar".

## Planilha do Excel

Colunas reconhecidas (a ordem não importa; só **Código** é obrigatória):
`Código`, `Nome`, `Descrição`, `Categoria`, `Preço`, `Preço promocional`, `Qtd. por caixa`, `Tag`, `Cores`, `Link da imagem`.
Use **Baixar modelo** no painel. Na importação, o cliente escolhe entre atualizar/adicionar ou substituir tudo.
Um produto com preço promocional menor que o preço aparece com o selo **PROMO -X%** pulsando ao lado da foto.

## Fotos pelo Google Drive

1. O cliente coloca as fotos numa pasta do Drive, com o **código** no nome: `1020.jpg`, `1020_2.jpg`, `1020-azul.png`.
2. Compartilha a pasta como **Qualquer pessoa com o link – Leitor**.
3. Cola o link da pasta no painel e clica em **Buscar fotos do Drive**. Subpastas (1 nível) também são lidas.

Para isso funcionar, o administrador precisa de **uma** chave de API do Google:

1. Acesse https://console.cloud.google.com, crie um projeto.
2. Em **APIs e serviços → Biblioteca**, ative **Google Drive API**.
3. Em **Credenciais → Criar credenciais → Chave de API**. Restrinja a chave à Google Drive API e ao seu domínio (`https://SEU-USUARIO.github.io/*`).
4. Cole a chave em `catalogo/config.js`, no campo `googleApiKey`.

## Ativar o Firebase (dados na nuvem)

1. Crie um projeto em https://console.firebase.google.com.
2. **Authentication → Método de login → E-mail/senha**: ativar.
3. **Authentication → Usuários → Adicionar usuário**: crie o administrador com o mesmo e-mail de `admins` em `config.js`.
4. **Firestore Database → Criar banco de dados** (modo produção).
5. **Firestore → Regras**: cole o conteúdo de `firestore.rules`, troque `admin@catalogo.com` pelo seu e-mail de admin e publique.
6. **Configurações do projeto → Seus apps → Web (</>)**: copie o objeto de configuração para `firebase` em `config.js`.
7. Em **Authentication → Configurações → Domínios autorizados**, adicione `SEU-USUARIO.github.io`.
8. Em `config.js`, mude `modo` para `"firebase"`.

No modo Firebase, a troca de senha é feita por e-mail de redefinição. Cada catálogo é salvo num único documento (limite de ~1 MB, o suficiente para milhares de produtos e uma capa comprimida).

## Carrinho e categorias

- **Aba Categorias:** mostra um cartão por categoria (com a foto de um produto, quantidade de itens e quantos estão em promoção). Ao tocar, abre os produtos daquela categoria.
- **Carrinho:** o comprador adiciona produtos pelo botão **+ Adicionar** ou pela página do produto (com quantidade). O carrinho fica salvo no aparelho dele, mostra o total e envia o pedido completo para o WhatsApp da loja, com nome, itens, quantidades, valores e observação.
- O botão do carrinho só funciona se a loja tiver o WhatsApp cadastrado no painel.

## Vendedores, representantes e preços protegidos

- No painel, a loja cria contas de **Vendedor** ou **Representante**, e pode bloquear, trocar a senha ou excluir cada uma.
- **Os preços só aparecem para quem está logado:** a loja, os vendedores e os representantes dela (e o administrador). Clientes veem "Preço sob consulta" e o selo PROMO, sem valores.
- Os preços ficam guardados à parte, em `catalogs/{loja}/private/prices`, protegidos pelas regras do Firestore. Não estão no documento público do catálogo.
- O vendedor ou representante entra pela mesma tela de login e cai direto no catálogo da loja, com preços e um carrinho de **Orçamento** que monta a mensagem com valores e total para enviar ao cliente pelo WhatsApp.
- Se a loja for bloqueada ou o acesso vencer, a equipe dela também perde o acesso.
- Catálogos antigos: ao abrir o painel, a loja move automaticamente os preços para a área protegida.

**Importante:** depois de atualizar o site, publique novamente o conteúdo de `firestore.rules` no Firebase.

## Aviso de renovação do plano

- Configure em `config.js` → `renovacao`: o WhatsApp de contato (`11993975886`) e com quantos dias de antecedência o aviso aparece (`avisoDias: 7`).
- **Painel da loja:** faltando 7 dias ou menos, aparece no topo "Seu plano vence em X dias" com o botão **Renovar pelo WhatsApp** (mensagem pronta com nome da loja, e-mail e data). Faltando 2 dias ou menos, o aviso fica vermelho.
- **Login:** se o plano já venceu, aparece o botão **Renovar meu plano pelo WhatsApp**.
- **Administrador:** lojas vencendo ou vencidas ganham o botão **Avisar ⏳**, que abre a mensagem de lembrete (editável) para enviar ao WhatsApp da loja ou por e-mail, com o link direto para renovar.
- O site não tem servidor, então o lembrete não é disparado sozinho: o administrador clica em Avisar e confirma o envio no WhatsApp ou no e-mail.

## Logo e ícone da aba (favicon)

- No painel da loja, aba **Minha loja**, campo **Logo e ícone da aba**: a loja envia uma imagem (de preferência quadrada, PNG com fundo transparente).
- O sistema ajusta a imagem para 192 × 192 px e mostra uma prévia de como fica a aba do navegador.
- O logo vira o ícone da aba do catálogo (e do atalho na tela inicial do celular), aparece no topo do catálogo, na página do orçamento e no cabeçalho do PDF.
- Cada loja tem o seu logo; quem não enviar continua com o ícone padrão do navegador.

## Quantidade por caixa

- Cada produto pode ter a **quantidade por caixa**. No anúncio aparece um selo com ícone de caixa e **CX 12** ao lado do código.
- Preencha pela planilha (coluna `Qtd. por caixa`; também são aceitos os nomes `Caixa`, `CX`, `Qtd caixa`, `Embalagem`, `Master`) ou no cadastro do produto no painel. Aceita `12`, `cx 12` ou `12 un`.
- Aparece também na página do produto, no carrinho, nas mensagens de WhatsApp (`(cx 12)`), na página e no PDF do orçamento (`Caixa com 12 un.`), e sai na exportação do Excel.
- Se a planilha importada não tiver essa coluna, a quantidade por caixa já cadastrada é mantida.

## Tags de Novidade e Promoção

- Ao editar o produto no painel, marque **✨ Novidade** e/ou **🔥 Promoção**.
- Na planilha, use a coluna **`Tag`** (também aceita `Etiqueta`, `Selo`, `Destaque`) com `Novidade`, `Promoção` ou as duas: `Novidade, Promoção`. Sem a coluna, as tags já marcadas são mantidas. A exportação do Excel traz a coluna preenchida.
- No catálogo: selo **NOVO** (preto, com brilho) no canto esquerdo do anúncio, seção **✨ Novidades** no topo e filtro **Só novidades**. A tag Promoção mostra o selo **PROMO** e coloca o produto na seção Promoções mesmo sem preço promocional.
- A promoção continua sendo marcada sozinha quando o preço promocional é menor que o preço.

## Dados do cliente ao finalizar o pedido

- No carrinho, antes de enviar, o comprador informa **nome ou razão social**, **CNPJ** e **WhatsApp para contato** (os três são obrigatórios).
- O CNPJ ganha máscara automática e tem os dígitos verificadores conferidos (CPF também é aceito). O telefone ganha máscara `(11) 99999-9999`.
- Os dados vão na mensagem do WhatsApp, no orçamento salvo, na página do orçamento e no PDF (bloco Cliente).
- O comprador não precisa digitar de novo: os dados ficam salvos no aparelho dele. Para vendedores e representantes os campos começam vazios (cada orçamento é de um cliente).

## Melhorias de uso (pacote 2)

- **Esqueci minha senha** no login: envia o e-mail de redefinição pelo Firebase.
- **Barra "Finalizar pedido"** fixa no rodapé do celular, com a quantidade de produtos e unidades.
- **Pedido por caixa**: em produtos com CX, os botões + e − andam de caixa em caixa (ex.: 2 cx · 24 un). O carrinho avisa quando a quantidade não fecha caixa. Mensagens e PDF mostram unidades e caixas.
- **Histórico de orçamentos** (aba Orçamentos do painel): busca por cliente, CNPJ, vendedor ou número; filtro por vendedor e período; total somado e ticket médio; botões para abrir o PDF, enviar ao cliente e copiar o link. Mostra os orçamentos criados a partir desta versão.
- **Desfazer exclusão** de produto por alguns segundos.
- **Voltar ao topo** no catálogo.
- **Renovar em 1 clique** no aviso de vencimento do administrador (+30 dias, +90 dias, +1 ano).

**Importante:** publique de novo o `firestore.rules` (os orçamentos agora podem ser listados pela própria loja).

## Painel "Mais procurados"

- Nova aba **📈 Mais procurados** no painel da loja, com período de 7, 30 ou 90 dias.
- Números: visitas (uma por pessoa por dia, com tendência), produtos vistos, adições ao carrinho e itens em pedidos.
- Gráfico de visitas por dia (com tabela) e ranking dos produtos mais procurados (vistos, carrinho, pedidos e procura geral).
- O que os clientes buscaram, o que **buscaram e não encontraram** (oportunidades) e as categorias mais abertas.
- Acessos da loja e da equipe não contam como visita. Os eventos são juntados e gravados de uma vez (a cada 15 s ou ao sair), um registro por loja por dia em `stats/{loja}_{data}`.

**Importante:** publique de novo o `firestore.rules` (coleção `stats`).

## Assinatura por Pix (plano mensal)

Configure em `config.js`:
- `planos`: lista de planos (id, nome, valor, dias; opcional `de` = preço cheio riscado e `selo`). Hoje: **Mensal R$ 996 / 30 dias** e **Anual R$ 11.354,40 / 365 dias** (996 × 12 = 11.952 com 5% de desconto).
- `pix`: **chave** (hoje: CPF 45854113805) (celular no formato `+5511999999999`, CPF/CNPJ só números, e-mail ou chave aleatória), **nome** e **cidade** do titular como estão no banco.

Fluxo:
1. O cliente abre **Assinar** (link no login, página `cadastro.html`) e preenche loja, endereço do catálogo, responsável, CNPJ, WhatsApp e e-mail.
2. Aparece o plano com **QR Code Pix** e **Pix copia e cola** já com o valor (o dinheiro cai direto na sua conta, sem intermediário).
3. Ele toca em **Já paguei** e envia o comprovante pelo WhatsApp de renovação.
4. No painel do administrador, em **Pedidos de liberação**, você confere o Pix no banco e clica em **Aprovar e liberar**: a conta é criada com 30 dias e o cliente recebe um e-mail para criar a senha (no modo de teste aparece uma senha provisória). Há uma mensagem pronta para avisar no WhatsApp.
5. **Renovação:** no painel da loja (aviso de vencimento ou aba Compartilhar) o botão **Pagar com Pix** gera um pedido de renovação; ao aprovar, o acesso ganha +30 dias.

O sistema não confirma o Pix sozinho (isso exige um intermediador e servidor). A confirmação é sua, no banco.

**Importante:** publique de novo o `firestore.rules` (coleção `pedidos`).

## Cores do produto (variações sortidas)

- No editor do produto, campo **Cores**: digite separado por vírgula ("Azul, Rosa, Verde") ou toque nas cores mais comuns.
- Na planilha, coluna **`Cores`** (também aceita `Cor`, `Cores sortidas`, `Variação`, `Variações`). Separadores aceitos: vírgula, ponto e vírgula, barra ou "e". Sem a coluna, as cores já cadastradas são mantidas.
- O sistema reconhece cerca de 80 nomes de cores em português (e códigos como `#ff0000`); "Sortido"/"Colorido" vira um círculo multicolor. Cor desconhecida aparece com listras.
- No catálogo: bolinhas de cor no anúncio e, na página do produto, a lista "Cores sortidas na caixa" (quando o produto tem Qtd. por caixa) ou "Cores disponíveis".
- Também aparece no carrinho, nas mensagens de WhatsApp, na página e no PDF do orçamento e na exportação do Excel.

## Selos de segurança

O login, o cadastro e o rodapé do catálogo mostram selos de confiança. Todos são verdadeiros:

- **Conexão criptografada:** o site abre por HTTPS.
- **Login protegido:** o login usa o Google Firebase.
- **Dados na nuvem:** os dados ficam no Google Cloud.
- **Pagamento via Pix:** aparece só no cadastro.
- **Verificar no Google:** um link que abre o relatório de Navegação Segura do Google para o seu domínio, para qualquer pessoa conferir.

Para mudar os selos, edite `TRUST` e `TRUST_SETS` em `js/common.js`.

## Acessos ao sistema (só para o administrador)

O painel do administrador tem a seção **Acessos ao sistema**, com quatro números:

- **Online agora:** lojas, vendedores e representantes que usaram o sistema nos últimos 5 minutos.
- **Pessoas no sistema:** quantas pessoas diferentes entraram no período.
- **Entradas:** conta uma por pessoa por dia.
- **Visitas aos catálogos:** visitas dos clientes, somando todas as lojas.

A seção também tem um gráfico por dia (de visitas ou de pessoas), a lista de quem está online e as lojas mais acessadas.

> Depois de atualizar, publique de novo o `firestore.rules` no Console do Firebase. Ele traz a coleção `acessos`, o campo `lastSeen` e a leitura das estatísticas pelo admin.

## Aviso para todas as lojas

No painel do administrador, aba **Início**, o cartão **📣 Aviso para as lojas** publica um recado para todas as lojas.

- **Tipos:** Novidade, Informação, Manutenção ou Importante.
- **Botão com link:** opcional.
- **Quem vê:** lojas e equipes, ou só os donos das lojas.
- **Validade:** de 1 a 30 dias, ou até você tirar do ar.

O aviso aparece no topo do painel da loja. Vendedores e representantes também veem o aviso no catálogo, mas nunca no modo apresentação. Os clientes nunca veem.

Cada pessoa fecha o aviso em **Entendi**. O tipo **Importante** não tem esse botão e fica visível até sair do ar.

> Requer publicar o `firestore.rules` atualizado, que traz a coleção `avisos`.

## Fator de preço

No painel da loja, aba **Produtos**, o botão **× Fator de preço** multiplica todos os preços. Por exemplo, com fator 2× um produto cadastrado por R$ 10 aparece por R$ 20.

- **Onde vale:** no catálogo, no carrinho e no orçamento. O preço promocional também é multiplicado.
- **Arredondamento:** sem arredondar, terminar em ,90 ou valor inteiro.
- **Preço cadastrado:** continua guardado sem fator, e é ele que vai na planilha Excel.
- **Desligar:** o botão **Desligar fator** volta a mostrar os preços como foram cadastrados.

O fator fica em `catalogs/{loja}/private/ajustes`, protegido pelas mesmas regras dos preços.

## Pedido mínimo

No painel da loja, aba **Minha loja**, o cartão **Pedido mínimo** define o mínimo para enviar um pedido.

**Opções:**
- **Ativar ou desligar** o pedido mínimo.
- **Tipo do mínimo:** valor em R$, caixas, peças ou produtos diferentes.
- **Mensagem própria** (opcional).
- **Mostrar no topo do catálogo.**
- **Exigir também da equipe:** vendedores e representantes também precisam respeitar o mínimo.

**Como funciona no carrinho:**
- O carrinho mostra uma barra com quanto falta. Enquanto o mínimo não for atingido, o botão de enviar fica bloqueado.
- **Mínimo em R$:** como o cliente não vê preços, para ele aparece só o aviso. A trava vale para a equipe, que vê os preços.
- **Equipe sem a trava:** se a opção "exigir também da equipe" estiver desmarcada, a equipe pode enviar abaixo do mínimo, mas o sistema pede confirmação antes.

## PDF do pedido no "Consultar preço"

Quando o cliente toca em **Consultar preço pelo WhatsApp**, o sistema salva o pedido sem preços e coloca na mensagem o link **📄 PDF do pedido**. No celular, o carrinho também oferece **Enviar PDF** para mandar o arquivo direto.

**O PDF e a página do link:**
- O documento aparece como **PEDIDO**, e não como orçamento.
- Mostra cliente, CNPJ, contato, produtos, caixas e cores.
- No lugar do preço aparece **"Preço a consultar"**.

**No painel da loja:** os pedidos dos clientes aparecem na aba **Orçamentos** com a etiqueta "Pedido do cliente".

> Requer publicar o `firestore.rules` atualizado. A nova regra deixa o cliente, sem login, criar o pedido da loja ativa.

### Retirada em mãos

No cartão **Pedido mínimo**, marque **Oferecer retirada em mãos com outro valor mínimo**. Defina o mínimo da retirada e, se quiser, o endereço e o horário.

- **No carrinho:** o cliente escolhe **🚚 Entrega** ou **🏪 Retirada em mãos**, e o mínimo muda conforme a escolha.
- **Sem mínimo:** use 0 para a retirada não ter mínimo.
- **No pedido:** a forma de recebimento vai na mensagem do WhatsApp, no PDF e no orçamento.
- **No topo do catálogo:** aparecem os dois mínimos.

## Mostrar preços para os clientes (Sim/Não)

No painel da loja, aba **Minha loja**, o cartão **Mostrar preços para os clientes** controla quem vê os preços.

**Com "Não"** (padrão): só a loja e a equipe veem os preços. O cliente vê "Preço sob consulta".

**Com "Sim":**
- Qualquer pessoa que abrir o catálogo vê os preços, já com o fator de preço.
- O preço da caixa também aparece.
- O carrinho mostra o total.
- O botão vira **Enviar pedido pelo WhatsApp**, e a mensagem e o PDF levam valores e total.

**Detalhes técnicos:**
- Os preços públicos ficam em `store.precosPublicos`, no documento público do catálogo. Eles são refeitos sempre que a loja salva ou muda o fator.
- Com "Não", esse campo é apagado.
- O modo apresentação da equipe continua sem preços.

## Revista do catálogo (apresentação e PDF)

O endereço `revista.html?loja=SEU-ENDERECO` mostra o catálogo como uma revista em páginas A4:

- **Capa:** foto, título grande com destaque na cor da loja, ano, frase, até 4 benefícios com ícones, logo e slogan.
- **Índice:** todas as categorias com ícone automático, o número da página e o botão **Veja mais**, que leva até a categoria.
- **Páginas de produtos:** 6 por página, com foto, nome, código, preço, caixa e as linhas da descrição (medidas, NCM etc.). Também mostram cores, Novidade e Promoção. As novidades vêm primeiro.

**Quem vê preços na revista:** segue a mesma regra do catálogo. A equipe logada vê os preços. O cliente só vê se a opção "Mostrar preços para os clientes" estiver em Sim. Com `&apresentacao=1` ou `&precos=0`, a revista sai sem preços.

**Baixar em PDF:** o botão **Baixar PDF** abre a janela de impressão. Lá, escolha *Salvar como PDF* e o tamanho A4.

**Onde personalizar:** no painel da loja, aba **Compartilhar**, cartão **📖 Revista do catálogo**, em **Personalizar a capa**. Os dados ficam em `store.revista`.

**Atalhos:**
- botão **📖 Revista** na barra da equipe dentro do catálogo;
- link **📖 Catálogo em revista** no topo do catálogo, para os clientes.

**Dica de cadastro:** use a descrição do produto para as linhas de detalhe, separando com ponto e vírgula. Exemplo: `NCM: 3924.10.00; MEDIDAS: 30X120CM`.

### Personalização da revista (editor com prévia ao vivo)

No painel da loja, aba **Compartilhar**, o botão **🎨 Personalizar revista** abre o editor. A prévia ao lado mostra a capa, o índice, as 2 primeiras páginas de produtos e a contracapa.

O que dá para mudar:

- **Estilo:** Moderno (padrão), Minimal, Bloco ou Ondas.
- **Cores e fontes:**
  - cor principal, cor de apoio e fundo das páginas;
  - 8 combinações prontas;
  - fonte dos títulos e fonte dos textos (Montserrat, Poppins, Sora, DM Sans, Playfair ou Bebas Neue).
- **Capa:**
  - título, destaque, ano ou edição, frase (*destaque*) e slogan;
  - foto;
  - até 4 benefícios com ícone, que também podem ficar escondidos.
- **Páginas de produtos:**
  - 4, 6 ou 9 produtos por página;
  - etiqueta de preço em pílula, faixa ou só texto;
  - ordem por categoria ou por nome;
  - o que mostrar: código, preço, caixa, descrição, cores, Novo/Promo;
  - índice ligado ou desligado.
- **Contracapa:** título e texto, com o WhatsApp, o Instagram e o link do catálogo.

Tudo fica salvo em `store.revista`.

### Capa e índice livres, e logo próprio da revista

O editor também permite ajustar livremente a capa, o logo e o índice.

**Capa:**
- **Layout:** do estilo, foto cheia, foto em cima, dividida ou só cor.
- **Título:** posição (topo, centro ou base), alinhamento (esquerda, centro ou direita) e tamanho.
- **Cores do título:** próprias, para o título e para o destaque.
- **Foto:** quanto escurecer e qual parte enquadrar (topo, centro ou base).
- **Benefícios:** em cartões em linha ou em lista.

**Logo:**
- O logo da revista pode ser enviado, em PNG com fundo transparente, inclusive horizontal. Ele aparece na capa, no rodapé das páginas e na contracapa.
- Também dá para escolher a posição (6 posições ou esconder), o tamanho e se o nome da loja aparece junto.

**Índice:**
- título e texto próprios;
- formato em lista, em 2 colunas ou em cartões com a foto de um produto de cada categoria;
- alinhamento do título;
- mostrar ou esconder ícones, números de página e o botão "Ver";
- imagem de destaque com a foto de um produto, uma foto própria ou nenhuma.

Tudo fica salvo em `store.revista`.

## Conta de representante (vários fornecedores)

A página inicial tem duas abas: **Lojas** e **Para representantes**. A aba de representantes explica o serviço e leva para o cadastro `cadastro.html?conta=representante`.

**Como funciona a conta:**
- O representante é cliente do sistema: tem o mesmo plano e é liberado pelo administrador.
- O perfil fica com `conta: "representante"`. O endereço escolhido no cadastro vira a **vitrine** (`catalogs/{slug}` com `hub: true`).
- No painel, o representante vê a barra **Seus fornecedores**, onde pode:
  - **+ Novo fornecedor:** cria `catalogs/{slug}` com `repSlug` = vitrine.
  - **Trocar de fornecedor.**
  - **Editar vitrine:** nome, frase, WhatsApp, Instagram, cor e logo.
- Cada fornecedor tem produtos, preços, fotos, fator, pedido mínimo, revista e "Mais procurados" separados.
- A aba Equipe não aparece para o representante.
- **Excluir fornecedor** fica na aba Minha loja.

**Vitrine pública:** `representante.html?r=SLUG` mostra todos os fornecedores ativos, com os botões "Ver catálogo" e "Revista". Abrir `loja.html?loja=SLUG-DA-VITRINE` leva para a vitrine.

**Preços:** o representante vê os preços em qualquer catálogo dele, porque é o dono. O cliente segue a regra de cada fornecedor.

**Acesso:** renovar, bloquear ou excluir a conta vale para todos os catálogos dela.

**Administrador:**
- No formulário de nova loja há o tipo de conta **Loja** ou **Representante**.
- O pedido de cadastro traz o campo `conta`.
- A lista de lojas mostra a etiqueta "Representante" e o número de fornecedores.

> Requer publicar o `firestore.rules` atualizado. Ele deixa o representante criar e apagar os catálogos dos seus fornecedores e aceita o campo `conta` no pedido.

### Importadores, planilha de vários e desconto do representante

**Cadastro do importador:** no painel do representante, **+ Novo importador** ou **Editar importador** abrem uma janela com:
- nome do importador;
- **logo**;
- cor do catálogo;
- **desconto máximo (%)** que o representante pode conceder.

O desconto máximo fica nos ajustes privados (`catalogs/{slug}/private/ajustes.descontoMax`), então o cliente não vê. O WhatsApp do catálogo novo é o da vitrine do representante.

**Planilha de vários importadores:** o botão **📥 Planilha de vários** aceita a mesma planilha de produtos com a coluna **Fornecedor** (ou "Importador").
- O sistema agrupa os produtos por fornecedor.
- Cria os importadores que ainda não existem e atualiza (ou substitui) os produtos dos que já existem.
- Linhas sem fornecedor são ignoradas.
- O botão **Modelo** baixa a planilha já com a coluna Fornecedor.

**Desconto no orçamento:** quem vê os preços tem, no carrinho, o campo **Desconto para este cliente**, com atalhos 3%, 5%, 10% e Máx.
- O desconto é limitado ao máximo do importador.
- O carrinho mostra o subtotal, o desconto e o total.
- O desconto vai na mensagem do WhatsApp, no PDF, na página do orçamento e no histórico. No orçamento, o campo salvo é `desconto`.

## Pedidos e Clientes

### Aba **Pedidos** (antiga "Orçamentos")
A aba reúne os orçamentos da equipe e os pedidos que os clientes mandam pelo "Consultar preço".

**Situação de cada pedido:**
- Novo → Em negociação → Venda fechada → Em separação → Faturado → Entregue, ou Perdido/cancelado.
- A situação muda direto na lista e fica salva com data e histórico (`status`, `statusAt`, `historico`).

**Números do topo:** em aberto (com o valor em negociação), vendido, conversão e ticket médio, calculados com os filtros escolhidos.

**Filtros:** situação (com contadores), busca, vendedor, importador (para o representante) e período.

**Menu ⋯ de cada pedido:**
- **Anotar** (`nota`);
- **Repetir este pedido**;
- **Histórico da situação**;
- **Copiar link**.

### Aba **Clientes**
É montada sozinha a partir dos pedidos. O cliente é identificado pelo CNPJ ou CPF, ou pelo telefone.

**Cada cliente mostra:**
- quantidade de pedidos e de vendas;
- total comprado e média;
- data do último pedido;
- situação: **Ativo** (até 30 dias), **Esfriando** (31 a 60), **Parado** (mais de 60) ou **Só orçou**.

**Ações:**
- **WhatsApp**, com uma mensagem pronta para chamar de volta quem está parado;
- **Repetir último pedido**;
- **Ver pedidos**;
- **Exportar Excel**.

**Repetir pedido:** o link `loja.html?loja=...&repetir=ID` carrega os produtos e os dados do cliente no carrinho. Produtos que saíram do catálogo são avisados.

> Requer publicar o `firestore.rules` atualizado. Ele deixa o dono, quem criou e a equipe mudarem a situação e a anotação do pedido.

## Área de Embalagem

O login tem, no topo, a opção **📦 Embalagem**, que leva para `embalagem.html`. É uma subpágina com login próprio, para os clientes que pedem criação de embalagem.

**Admin (aba 📦 Embalagens):**
- cadastra os clientes de embalagem (conta `role: "embalagem"`), com nome, empresa, e-mail, senha e WhatsApp;
- envia o acesso pelo WhatsApp, troca a senha, bloqueia ou exclui o cliente;
- muda a **situação da produção**: Pedido recebido → Em análise → Em criação → Aguardando sua aprovação → Em ajustes → Arte aprovada → Em produção → Pronto/enviado → Concluído, ou Cancelado. Pode deixar um recado para o cliente;
- **anexa arquivos** (artes, provas), conversa com o cliente e avisa pelo WhatsApp.

**Prazo dos arquivos:** ao marcar **Concluído**, os arquivos ficam disponíveis por **30 dias**. Depois disso, os anexos são apagados sozinhos na próxima vez que o admin abrir a aba. O histórico do projeto continua.

**Cliente:**
- faz um **novo pedido** com nome do projeto, quantidade ou tamanho, **observação**, **anexos** (até 20 MB cada; os maiores vão por link do Drive ou WeTransfer) e link opcional;
- acompanha as etapas numa linha do tempo;
- baixa os arquivos, envia mais arquivos e conversa com você.

**Como os arquivos são guardados:** em partes de cerca de 510 KB na coleção `emb_partes`, sem precisar do Firebase Storage. O projeto fica em `emb_projetos`.

> Requer publicar o `firestore.rules` atualizado, que traz as coleções `emb_projetos` e `emb_partes`.

### Atualização: "Pedidos de Designer"

A Área de Embalagem agora se chama **Pedidos de Designer**. A página continua em `embalagem.html`.

**Tipos de pedido:** Embalagem, **Vídeo**, **Anúncio**, Posts para redes sociais, Logo/identidade visual, Catálogo/revista e Outro. Cada tipo tem um campo de detalhes próprio (por exemplo, duração e formato do vídeo). O pedido também tem prazo opcional (`tipo`, `prazo`).

**Cadastro grátis:** o cliente cria a conta sozinho na aba **Criar conta grátis** (`DB.signupDesign`, `origem: "cadastro"`). As regras permitem criar só a própria conta, e só como `role: "embalagem"`.

**Acompanhamento:**
- resumo no topo: em andamento, aguardando você e concluídos;
- filtros;
- barra de andamento por pedido ("Etapa 3 de 9 · 25%"), com a data da última atualização;
- linha do tempo das etapas.

**Admin:** filtro por tipo, etiqueta do tipo em cada pedido, prazo em destaque e etiqueta "cadastro grátis" nos clientes.

> Requer publicar o `firestore.rules` atualizado, por causa do cadastro grátis.

## Aplicativo para computador (instalar no PC)

O sistema pode ser instalado em qualquer computador e abre numa janela própria, direto no login normal (mesmo e-mail e senha).

- **Página de instalação:** `catalogo/instalar.html` (botão **💻 Instalar no computador** na tela de login).
- **Opção 1 — um clique (Chrome/Edge, Windows/Mac/Linux):** o site é um aplicativo instalável (PWA): `manifest.webmanifest`, `sw.js` e ícones em `catalogo/app/`.
- **Opção 2 — instalador do Windows:** `catalogo/app/Instalar-MV-Catalogo.bat` cria o atalho **MV Catálogo** na Área de Trabalho e no Menu Iniciar, abrindo o Chrome ou o Edge em modo aplicativo (`--app=`).
- **Computador remoto:** mande o link `https://mvcatalogo.com.br/catalogo/instalar.html` ou abra pelo AnyDesk/TeamViewer e siga a opção 1 ou 2.
- O `sw.js` não guarda cache: o aplicativo sempre carrega a versão mais nova do site. Sem internet ele mostra um aviso para tentar de novo.
- Para trocar o ícone, substitua os arquivos em `catalogo/app/` (mesmos nomes e tamanhos).
