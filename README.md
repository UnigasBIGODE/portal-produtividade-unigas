# Portal de Produtividade e Custos — Unigás

Produtividade dos gasistas, notas **EXEC/NEXEC** e **custos** por gasista e contrato (**INTERIOR** e **VALE**), com mapa de calor por município.

- **Site:** React + TypeScript + Vite + Tailwind, com o mesmo design system do Portal NC (vidro, Manrope, tema claro/escuro, abertura com a logo, modo leve). Gráficos em Recharts e mapa em Leaflet/OpenStreetMap (sem chave de API).
- **Banco de dados:** uma planilha do Google Sheets, acessada por um Web App do **Google Apps Script** (pasta [`apps-script/`](apps-script)).
- **Imagens:** fotos e anexos dos gasistas ficam numa pasta do **Google Drive** criada pelo script.
- **Publicação:** GitHub Pages, automática a cada push na `main` ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)).

## Telas

| Tela | O que mostra |
| --- | --- |
| Visão geral | 5 indicadores com variação vs. período anterior, evolução por dia/semana/mês/ciclo e contrato, composição de custos, eficiência vs. custo por gasista, seguimentos e top 15 municípios/tipos. Exporta o consolidado em Excel. |
| Mapa de calor | Tabela dinâmica Gasista › Cidade › Seguimento × EXEC/NEXEC (outras hierarquias disponíveis) e mapa com bolhas por município e camada de calor. |
| Gasistas | Ranking completo (produtividade + custos), detalhe por serviço/motivo/município/período e ficha com foto e anexos do Drive. |
| Contrato × período | Consolidado INTERIOR e VALE por período, com abas por bloco. |
| Municípios e serviços | Municípios, seguimentos e tipos de serviço com taxa NEXEC e principais causas. |
| Administração | Importar (Excel/CSV/colar), Custos (editor), Usuários, Municípios (coordenadas) e Configurações. |

Os filtros (período **De/Até** livre, contrato, status, seguimento, município, busca) valem para todas as telas, e clicar nos gráficos filtra o painel.

## 1. Banco de dados (Google Sheets + Apps Script)

1. Crie uma planilha nova no Google Sheets (ex.: **Portal Produtividade – Banco**).
2. Menu **Extensões › Apps Script**. Apague o conteúdo do `Código.gs` e crie um arquivo para cada `.gs` da pasta `apps-script/` (mesmos nomes), colando o conteúdo.
3. Em **Configurações do projeto** (engrenagem), marque *Mostrar o arquivo de manifesto "appsscript.json"* e cole o conteúdo de `apps-script/appsscript.json`.
4. Selecione a função **`setup`** e clique em **Executar**. Autorize o acesso. Isso cria as abas, a pasta de imagens no Drive e o administrador (o seu e-mail Google) com a senha provisória **`Trocar1234`**.
5. **Implantar › Nova implantação › App da Web**: *Executar como*: **Eu**; *Quem pode acessar*: **Qualquer pessoa**. Copie a URL que termina em `/exec`.

> O acesso aos dados exige login no portal (e-mail e senha). "Qualquer pessoa" só deixa o site conversar com o script.
> Depois de alterar o código do script, use **Implantar › Gerenciar implantações › Editar › Nova versão** para manter a mesma URL.

Como os dados ficam guardados:

- `N_AAAA_MM` — uma aba por mês com as notas. A mesma nota (mesmo número) nunca fica duplicada: a importação mais recente substitui a anterior, inclusive quando a data muda de mês.
- `Custos` — gasista, contrato, início, fim, salário/encargos, combustível, pedágio, outras despesas e Meta CI. No painel, cada valor é **rateado pelos dias** do período escolhido.
- `Usuarios`, `Sessoes`, `Municipios`, `Gasistas`, `Anexos`, `Importacoes`, `Config`.

## 2. Site no GitHub Pages

1. Envie esta pasta para um repositório no GitHub (branch `main`).
2. **Settings › Secrets and variables › Actions › Variables** → crie `VITE_API_URL` com a URL do passo 1.5.
3. **Settings › Pages › Build and deployment › Source**: **GitHub Actions**.
4. A cada push o site é publicado. Para publicar de novo sem mudar código: **Actions › Publicar no GitHub Pages › Run workflow**.

Para publicar só a **demonstração** (dados fictícios, backend simulado no navegador), crie a variável `VITE_DEMO` = `1` em vez de `VITE_API_URL`.

## 3. Rotina

- **Todo dia:** Administração › Importar → arraste o relatório (Excel com todas as abas, CSV ou colado do Excel). O tipo de cada aba (notas ou custos) é reconhecido pelos cabeçalhos. Modelos em [`docs/modelos/`](docs/modelos).
- **A cada ciclo:** lance os custos (importando a planilha ou em Administração › Custos → *Gasistas sem custo*).
- **Mapa:** cidades com nome diferente do IBGE aparecem em Administração › Municípios para receber a coordenada manual.

## Desenvolvimento local

```bash
npm install
npm run dev                         # pede VITE_API_URL em .env.local
VITE_DEMO=1 npm run dev             # demonstração, sem planilha
```

Logins da demonstração: `admin@unigas.demo` / `Admin1234`, `interior@unigas.demo` e `vale@unigas.demo` / `Demo1234` (cada gestor só vê o seu contrato).

## Créditos

Design system e componentes do Portal NC Unigás. Coordenadas dos municípios: [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (MIT). Mapa © colaboradores do OpenStreetMap. Logo e nome Unigás são da Unigás.

## Contratos dos gasistas (INTERIOR × VALE)

Quando a planilha não tem a coluna **CONTRATO**, a importação decide o contrato nesta ordem:
1. coluna CONTRATO da planilha;
2. cadastro em **Administração › Gasistas e contratos**;
3. cidade da nota (municípios da RM Vale do Paraíba e Litoral Norte = VALE);
4. INTERIOR.

Em *Gasistas e contratos*, "Salvar e corrigir notas já importadas" regrava o contrato das notas e dos custos já existentes.

## Preços Comgás e receita

Em **Administração › Preços Comgás** cadastre quanto a Comgás paga por tipo de serviço (com exceções opcionais por contrato e vigência).
Receita = notas EXEC × preço; Receita não realizada = NEXEC × preço; Margem = receita − custo operacional.
Também é possível importar uma planilha (Formato 3) com as colunas `TIPO DE SERVIÇO`, `VALOR` e, opcionalmente, `CONTRATO`, `INÍCIO` e `FIM`.

## Área Habitado (Prédios)

Menu próprio, que muda conforme o perfil do login (Administrador, Coordenação, Supervisor, Administrativo, Encarregado, Ligação).
O perfil e a sigla do encarregado são definidos em **Administração › Usuários**.

**Carga dos dados:** em *Habitado › Importar cronograma e BMs*, solte:
- o **CRONOGRAMA LNC** (abas "Unigás - LNC 2026/2027"), que é obrigatório;
- o **Controle de Obras – Habitado**, opcional, com status e etapas;
- a **BMS PENDENTES**, opcional, com as medições.

**Regras e dados:**
- Valores em R$ só saem do servidor para Administrador, Coordenação e Supervisor.
- O que a importação não interpretou fica em *A confirmar*.
- O que é editado no portal é preservado nas próximas cargas.
- O backend está em `apps-script/30_habitado.gs`, nas abas `Hab*` da planilha.
