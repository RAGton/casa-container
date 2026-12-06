# Requisitos e Controles de Segurança (`SECURITY`)

Mesmo antes de autenticação e nuvem (P9), a aplicação local deve cumprir controles rigorosos desde a fase P0/P1.

## 1. Riscos Identificados na Auditoria (v14)

- **XSS via `innerHTML`:** `app.js` e `section.js` montam HTML com template strings (`innerHTML`) usando dados do projeto/móveis/alertas. Caso um arquivo `.json` malicioso seja importado com strings HTML/JS em nomes de cômodos, móveis ou observações, há risco de execução de script.
- **Importação JSON sem limites:** `inpLoadJson` lê arquivos de qualquer tamanho sem validar limite (ex.: `<= 5 MB`) nem estrutura esperada.
- **Service Worker (`sw.js`):** Cacheia apenas GETs da mesma origem (`self.location.origin`), comportamento adequado, mas exige atualização de `CACHE_NAME` em releases.

## 2. Controles Obrigatórios (P0–P8)

1. **Sanitização e DOM Seguro:**
   - Criar helper `escapeHtml(str)` para qualquer dado interpolado em `innerHTML`, ou migrar progressivamente para `textContent` / criação segura de nós DOM.
   - Proibir `eval()`, `new Function()` e atributos inline `on*=` gerados dinamicamente.
2. **Validação de Importação (`.json`, futuro `.dxf`/`.glb`):**
   - Limite máximo de tamanho por arquivo (ex.: `5 MB` para `.json`, `25 MB` para `.glb`).
   - Validação estrita de esquema (tipos numéricos finitos, faixas válidas, rejeição de `__proto__`/`constructor`/`prototype` contra prototype pollution).
3. **Integridade e Recuperação de Dados:**
   - Versionamento de schema + backup automático antes de migrações no `localStorage`/`IndexedDB`.
   - Tratamento explícito de `QuotaExceededError` no armazenamento local.
4. **Dependências:**
   - Monitorar `npm audit` (atualmente 0 vulnerabilidades) e manter bibliotecas travadas via `package-lock.json`.
5. **Preparação para P9 (Futuro SaaS):**
   - Nenhum segredo ou chave de API embutida no frontend.
   - Quando houver backend/Supabase: RLS obrigatório por `user_id`/`workspace_id`, validação server-side de todos os payloads e rate limiting nas chamadas de IA.

## 3. Controles Implementados na Missão 02 (Validados em Navegador)

- `project-security.js` (`CasaSecurity`) implementa validação por allowlist/schema (`validateProjectPayload`), limite de `2 MB` por arquivo, profundidade máxima `12`, bloqueio de `prototype pollution` (`__proto__`, `constructor`, `prototype`), rejeição de payloads `<script>`/`javascript:`/`on*=`, e helpers `escapeHtml` / `sanitizeText`.
- Cards do Dashboard em `app.js` renderizados exclusivamente via `document.createElement` + `textContent` + `createElementNS`.
- Validado em Chromium real: importação de payload XSS rejeitada com erro controlado e `0` execuções de script.
