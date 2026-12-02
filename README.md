# 💧 Rateio da Conta de Água — Prédio (6 Unidades)

Aplicação web exclusiva para o cálculo e controle da conta de água unificada (**Sanepar Curitiba**) do prédio de 6 apartamentos, com **persistência real em nuvem via Planilha Google (Google Drive)** e histórico mensal.

---

## 🏢 Layout Padrão do Prédio (17,5 Pontos)

| Unidade | Andar | Perfil | Ocupação / Atividade | Peso |
| :--- | :--- | :--- | :--- | :---: |
| **Apartamento 01** | 1º Andar | Residencial | 1 adulto | **1,0** |
| **Apartamento 02** | 1º Andar | Comercial | Salão de Cabeleireiro | **4,0** |
| **Apartamento 03** | 2º Andar | Residencial | 3 adultos | **3,0** |
| **Apartamento 04** | 2º Andar | Comercial | Dentista Protético | **2,5** |
| **Apartamento 05** | 3º Andar | Residencial | 4 adultos | **4,0** |
| **Apartamento 06** | 3º Andar | Residencial | 3 adultos | **3,0** |

### Regras da Sanepar Curitiba incluídas no sistema:
- **Esgoto 85%:** Decomposição automática entre Água (`54,05%`) e Esgoto (`45,95%`).
- **Termômetro de Faixas:** Calcula o consumo médio por economia ($\text{m}^3 \div 6$) indicando se o prédio está na **Cota Mínima** ($\le 5\text{ m}^3$), **Faixa Econômica** ($6\text{–}10\text{ m}^3$), **Faixa de Alerta** ($11\text{–}15\text{ m}^3$) ou **Alto Consumo** ($>15\text{ m}^3$).
- **3 Modos de Parcela Fixa / Taxa Mínima:** `% da Fatura`, `R$ Total Fixo` ou `R$ por Unidade` (com atalho de `R$ 101,91/ap`, que é a cota mínima de 5 m³ em Curitiba).

---

## ☁️ Como Conectar à Planilha Google (Persistência Definitiva)

Para que suas alterações nas **Configurações** e o **Histórico de Contas** fiquem salvos permanentemente no seu Google Drive (e acessíveis de qualquer celular ou PC):

1. Acesse o [Google Drive](https://drive.google.com) e crie uma nova **Planilha Google** (ex: `Controle Agua Predio`).
2. Na planilha, clique no menu **Extensões → Apps Script**.
3. Apague o código que vem no editor e cole todo o conteúdo do arquivo [`google-apps-script.gs`](google-apps-script.gs) deste projeto.
   - *(Opcional)* Se quiser proteger contra alterações de terceiros, preencha a linha `const ADMIN_PIN = '1234';` com uma senha sua.
4. Salve o script (`Ctrl+S`).
5. Clique em **Implantar → Nova implantação**:
   - Clique na engrenagem ao lado de "Selecionar tipo" e escolha **App da Web**.
   - **Executar como:** `Eu` (sua conta Google).
   - **Quem pode acessar:** `Qualquer pessoa`.
   - Clique em **Implantar**, autorize as permissões da sua conta e copie a **URL do App da Web** (termina em `/exec`).
6. Abra o sistema no navegador, clique em **Configurações**, cole a URL no campo **URL do App da Web**, clique em **Testar e Carregar da Planilha** e depois em **Salvar e Aplicar**.
   - As abas `Configuracoes` e `Historico` serão criadas e preenchidas automaticamente na sua planilha!

> 💡 **Dica:** Depois de conectar, clique em **Compartilhar Link** para gerar uma URL que já inclui `?api=...`. Ao favoritar ou enviar esse link para outro aparelho, ele já abre conectado à sua planilha!

---

## 🚀 Como Usar Localmente ou Publicar no GitHub Pages

### Uso local no computador
Basta abrir o arquivo `index.html` diretamente no navegador (Chrome, Edge, Firefox).

### Acesso Online (GitHub Pages)
- **Repositório:** [github.com/israelddiacov/agua-predio-particular](https://github.com/israelddiacov/agua-predio-particular)
- **Site no GitHub Pages:** [israelddiacov.github.io/agua-predio-particular/](https://israelddiacov.github.io/agua-predio-particular/)

Para ativar ou verificar a publicação:
1. Acesse **Settings → Pages** no repositório acima.
2. Em **Branch**, selecione `main` e pasta `/ (root)`, e clique em **Save**.
