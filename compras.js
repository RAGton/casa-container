/**
 * ABA COMPRAS — Lista de compras por tópico + checklist persistido em banco de dados (IndexedDB)
 *
 * - Lista separada por tópicos (categorias) com marca/especificação de material de qualidade
 * - Quantidades calculadas do próprio projeto (takeoff elétrico NBR 5410 + hidráulico NBR 5626/8160)
 * - Checklist com status, quantidade comprada, preço pago e observação — gravado em IndexedDB
 *   (fallback automático para localStorage quando o IndexedDB estiver bloqueado)
 * - Tabela de gastos gerais por tópico (previsto x pago) e exportação CSV para comprar
 */
(function (root) {
  'use strict';

  const DB_NAME = 'casa-container-db';
  const DB_VERSION = 1;
  const STORE_ITENS = 'compras_itens';
  const STORE_META = 'compras_meta';
  const LS_FALLBACK = 'casa_container_compras_v1';

  function hasLocalStorage() {
    try {
      return !!(root && root.localStorage && typeof root.localStorage.getItem === 'function');
    } catch (_) {
      return false;
    }
  }

  function normalizeProjectId(projectId) {
    return String(projectId === undefined || projectId === null ? '' : projectId).trim();
  }

  // ======================= BANCO DE DADOS (IndexedDB + fallback) =======================
  const ComprasDB = {
    db: null,
    useFallback: false,
    memory: {},

    async init() {
      try {
        this.db = await new Promise((resolve, reject) => {
          if (!root.indexedDB) return reject(new Error('sem indexedDB'));
          const req = root.indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_ITENS)) db.createObjectStore(STORE_ITENS, { keyPath: 'id' });
            if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: 'k' });
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error || new Error('falha ao abrir o banco'));
          req.onblocked = () => reject(new Error('banco bloqueado por outra aba'));
        });
      } catch (_) {
        this.useFallback = true;
      }
      await this.loadAll();
      return this;
    },

    async loadAll() {
      if (this.useFallback || !this.db) {
        if (hasLocalStorage()) {
          try {
            this.memory = JSON.parse(root.localStorage.getItem(LS_FALLBACK) || '{}');
          } catch (_) {
            this.memory = {};
          }
        }
        return this.memory;
      }
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(STORE_ITENS, 'readonly');
          const store = tx.objectStore(STORE_ITENS);
          const out = {};
          const req = store.openCursor();
          req.onsuccess = () => {
            const cur = req.result;
            if (cur) {
              out[cur.value.id] = cur.value;
              cur.continue();
            } else {
              this.memory = out;
              resolve(out);
            }
          };
          req.onerror = () => resolve(this.memory);
        } catch (_) {
          resolve(this.memory);
        }
      });
    },

    async put(rec) {
      this.memory[rec.id] = Object.assign({}, this.memory[rec.id], rec);
      if (this.useFallback || !this.db) {
        if (hasLocalStorage()) {
          try {
            root.localStorage.setItem(LS_FALLBACK, JSON.stringify(this.memory));
          } catch (_) {}
        }
        return this.memory[rec.id];
      }
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(STORE_ITENS, 'readwrite');
          tx.objectStore(STORE_ITENS).put(this.memory[rec.id]);
          tx.oncomplete = () => resolve(this.memory[rec.id]);
          tx.onerror = () => resolve(this.memory[rec.id]);
        } catch (_) {
          resolve(this.memory[rec.id]);
        }
      });
    },

    async remove(id) {
      delete this.memory[id];
      if (this.useFallback || !this.db) {
        if (hasLocalStorage()) {
          try {
            root.localStorage.setItem(LS_FALLBACK, JSON.stringify(this.memory));
          } catch (_) {}
        }
        return;
      }
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(STORE_ITENS, 'readwrite');
          tx.objectStore(STORE_ITENS).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });
    },

    async clear() {
      this.memory = {};
      if (this.useFallback || !this.db) {
        if (hasLocalStorage()) {
          try {
            root.localStorage.removeItem(LS_FALLBACK);
          } catch (_) {}
        }
        return;
      }
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(STORE_ITENS, 'readwrite');
          tx.objectStore(STORE_ITENS).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });
    },

    async loadForProject(projectId) {
      const pid = normalizeProjectId(projectId);
      if (!pid) return {};
      const prefix = `${pid}::`;
      await this.loadAll();
      const out = {};
      for (const key of Object.keys(this.memory)) {
        if (!key.startsWith(prefix)) continue;
        const itemId = key.slice(prefix.length);
        if (!itemId) continue;
        const rec = Object.assign({}, this.memory[key], { id: itemId });
        delete rec.projectId;
        delete rec.itemId;
        out[itemId] = rec;
      }
      return out;
    },

    async putForProject(projectId, rec) {
      const pid = normalizeProjectId(projectId);
      if (!pid || !rec || !rec.id) return null;
      const prefix = `${pid}::`;
      const rawId = String(rec.id);
      const itemId = rawId.startsWith(prefix) ? rawId.slice(prefix.length) : rawId;
      if (!itemId) return null;
      const compositeId = `${prefix}${itemId}`;
      const stored = Object.assign({}, this.memory[compositeId], rec, {
        id: compositeId,
        projectId: pid,
        itemId,
      });
      await this.put(stored);
      const logical = Object.assign({}, stored, { id: itemId });
      delete logical.projectId;
      delete logical.itemId;
      return logical;
    },

    async clearProject(projectId) {
      const pid = normalizeProjectId(projectId);
      if (!pid) return;
      const prefix = `${pid}::`;
      for (const key of Object.keys(this.memory)) {
        if (key.startsWith(prefix)) delete this.memory[key];
      }
      if (this.useFallback || !this.db) {
        if (hasLocalStorage()) {
          try {
            root.localStorage.setItem(LS_FALLBACK, JSON.stringify(this.memory));
          } catch (_) {}
        }
        return;
      }
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(STORE_ITENS, 'readwrite');
          const store = tx.objectStore(STORE_ITENS);
          const req = store.openCursor();
          req.onsuccess = () => {
            const cur = req.result;
            if (cur) {
              if (cur.value && typeof cur.value.id === 'string' && cur.value.id.startsWith(prefix)) {
                cur.delete();
              }
              cur.continue();
            }
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });
    },

    async setMeta(k, v) {
      if (this.useFallback || !this.db) return;
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction(STORE_META, 'readwrite');
          tx.objectStore(STORE_META).put({ k, v });
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });
    },
  };

  // ============================ CATÁLOGO POR TÓPICO ============================
  // preco = valor de mercado de referência (R$) · qty = número ou função do contexto
  const CATEGORIAS = [
    { id: 'terreno', nome: '1 · Terreno, fundações e sapatas', icone: '⛏️' },
    { id: 'contêineres', nome: '2 · Contêineres e estrutura metálica', icone: '🏗️' },
    { id: 'alvenaria', nome: '3 · Alvenaria, muros e fechamento', icone: '🧱' },
    { id: 'drywall', nome: '4 · Drywall, isolamento e forro', icone: '🧱' },
    { id: 'qdc', nome: '5 · Elétrica — QDC e proteções', icone: '⚡' },
    { id: 'cabos', nome: '6 · Cabos, eletrodutos e canaletas', icone: '🔌' },
    { id: 'tomadas', nome: '7 · Tomadas, interruptores e iluminação', icone: '💡' },
    { id: 'dados', nome: '8 · RJ45, rede e automação', icone: '🌐' },
    { id: 'agua', nome: '9 · Encanamento — água fria e registros', icone: '💧' },
    { id: 'esgoto', nome: '10 · Esgoto, fossa e drenagem', icone: '🚿' },
    { id: 'banho', nome: '11 · Banho, cozinha e metais', icone: '🚿' },
    { id: 'piso', nome: '12 · Piso, revestimento e rodapé', icone: '🟫' },
    { id: 'pintura', nome: '13 · Pintura e acabamento', icone: '🎨' },
    { id: 'marcenaria', nome: '14 · Marcenaria e ferragens', icone: '🗄️' },
    { id: 'externa', nome: '15 · Pátio, varanda e paisagismo', icone: '🌿' },
    { id: 'ferramentas', nome: '16 · Ferramentas, EPI e limpeza', icone: '🧰' },
  ];

  const T = (id, cat, nome, spec, un, preco, qty, obs) => ({ id, cat, nome, spec, un, preco, qty, obs: obs || '' });

  function catalogoBase(ctx) {
    const L = ctx.layout.constants.LOT;
    const ft = ctx.footings.totals;
    const areaTerreno = L.AREA;
    const m2Interno = ctx.layout.summary.coveredInternalArea;

    return [
      // ---------- 1. TERRENO, FUNDAÇÕES E SAPATAS ----------
      T('ter_limpeza', 'terreno', 'Limpeza e locação do terreno', 'Serviço: capina, Corte de vegetação e marcação (10×50 m)', 'm²', 6.50, areaTerreno, 'Faixa de mercado R$ 5–12/m²'),
      T('ter_terraplenagem', 'terreno', 'Terraplenagem / regularização', 'Compactação de aterro (tipo de solo conforme o app)', 'm²', 18.00, areaTerreno, 'Depende do tipo de solo escolhido no app'),
      T('ter_cimento', 'terreno', 'Cimento CP II-32 (saco 50 kg)', 'Votoran / Votorantim / Nacional — CP II E-32', 'saco', 64.50, (c) => Math.ceil(((ft.concretePhase2M3 + ft.concretePhase5M3 + ft.concreteGarageM3) * 6.4) + 30), 'Faixa R$ 59–70 em MT/interior · SINAPI-MT R$ 55'),
      T('ter_areia', 'terreno', 'Areia média lavada', 'Areia de rio/media, entrega em caçamba', 'm³', 130.00, (c) => Math.ceil(((ft.concretePhase2M3 + ft.concretePhase5M3 + ft.concreteGarageM3) * 0.95) + 4), 'SINAPI set/2026: mediana BR R$ 130/m³'),
      T('ter_brita', 'terreno', 'Brita nº 1 (brita lavada)', 'Brita granítica, entrega em caçamba', 'm³', 139.00, (c) => Math.ceil(((ft.concretePhase2M3 + ft.concretePhase5M3 + ft.concreteGarageM3) * 0.85) + 3), 'SINAPI set/2026: mediana BR R$ 139/m³'),
      T('ter_ferro', 'terreno', 'Vergalhão CA-50 (12,5 mm e 8 mm)', 'Gerdau / ArcelorMittal — barras de 12 m', 'kg', 7.00, (c) => Math.ceil(ft.rebarPhase2Kg + ft.rebarPhase5Kg + ft.rebarGarageKg + 40), 'Compra por barra: 12,5mm 11,56 kg · 8mm 4,74 kg'),
      T('ter_aco_16', 'terreno', 'Aço CA-50 6,3 mm (estribo/amarração)', 'Gerdau / ArcelorMittal', 'kg', 7.30, 60, 'Estribos, amarração e arame recozido'),
      T('ter_arame', 'terreno', 'Arame recozido 18 (amarração)', 'Belga / Gerdau — rolo 1 kg', 'kg', 14.00, 8, '≈ 1 kg por 40 kg de armadura'),
      T('ter_formas', 'terreno', 'Formas de madeira para sapatas', 'Compensado 18 mm + sarrafos (sapatas 30×30)', 'm²', 95.00, (c) => Math.ceil((ft.concretePhase2M3 + ft.concretePhase5M3 + ft.concreteGarageM3) * 6), 'Estimativa · forma + travamento'),
      T('ter_madeira_forms', 'terreno', 'Serralhe (mão de obra de formas)', 'Carpinteiro de formas', 'm²', 55.00, (c) => Math.ceil((ft.concretePhase2M3 + ft.concretePhase5M3 + ft.concreteGarageM3) * 6), 'Cotação local'),
      T('ter_chapas', 'terreno', 'Chapa de ancoragem 200×200 mm + chumbadores', 'Chapa de aço galvanizado + 4 chumbadores', 'un', 240.00, (c) => 6 + 6 + 10, 'Fixação dos containers nas sapatas'),
      T('ter_impermeab', 'terreno', 'Impermeabilização das sapatas', 'Vidro penetration + manta asfáltica', 'm²', 48.00, (c) => Math.ceil((ft.concretePhase2M3 + ft.concretePhase5M3 + ft.concreteGarageM3) * 5), 'Proteção contra umidade do solo'),
      T('ter_fossa_aterro', 'terreno', 'Areia compactada (base de piso/radier)', 'Areia + compactação a 98%', 'm³', 95.00, (c) => Math.ceil(m2Interno * 0.25), 'Estimativa'),
      T('ter_brita_2', 'terreno', 'Bita/pedrisco (contrapiso e drenos)', 'Pedrisco britado', 'm³', 88.00, (c) => Math.ceil(m2Interno * 0.15), 'Estimativa'),

      // ---------- 2. CONTÊINERES E ESTRUTURA METÁLICA ----------
      T('est_container', 'contêineres', 'Contêiner Marítimo 40ft High Cube (usado)', 'Dry DC 40 HC, laudo estrutural e NF', 'un', 15000.00, 2, 'INCLUI frete até Pontes e Lacerda e descarregamento com munck · cenário alto R$ 18.000'),
      T('est_frete', 'contêineres', 'Içamento com caminhão munck', 'Já incluso no valor do contêiner (sem custo adicional)', 'un', 0, 2, 'Coberto: os R$ 15.000 do contêiner já vêm com frete e descarregamento com munck'),
      T('est_jateamento', 'contêineres', 'Jateamento do contêiner (Sa 2)', 'Granalha de aço + operador', 'm²', 6.44, (c) => 2 * 85, 'SICRO-SP abr/2026 · ~85 m² de fachada por módulo'),
      T('est_epoxi', 'contêineres', 'Fundo epóxi bicomponente', 'Resinas AG / Renobase — 18 L (rend. 69,44/l)', 'L', 69.44, (c) => 2 * 85 / 8, 'ML: epóxi 18 L R$ 1.250 (R$ 69,44/l)'),
      T('est_pu', 'contêineres', 'Tinta PU (poliuretano) externa', 'Pintecnica / Maza — kit 3,6 L (rend. 30 m²)', 'L', 97.41, (c) => 2 * 85 / 10, 'ML: kit 3,6 L R$ 350,66'),
      T('est_esquadria_container', 'contêineres', 'Porta de contêiner nova (lote)', 'Porta de aço cortável para abertura', 'un', 1450.00, 4, 'Vãos de passagem e janelas'),
      T('est_corte', 'contêineres', 'Corte de painéis e requadro em metalon', 'Serralheiro + solda + pintura', 'vb', 5500.00, 1, 'Cotação local · metalon R$ 8–10,50/kg'),
      T('est_metalon', 'contêineres', 'Metalon 50×50 e 100×50 (requadros)', 'Açotubo / Gerdau', 'kg', 9.50, 180, 'Mercado R$ 8,00–10,50/kg (dez/2026)'),
      T('est_sf_perfis', 'contêineres', 'Perfis Steel Frame (Ue 90×40, U 100×50, cartola)', 'Aço galvanizado a fogo Z275 (NBR 15253)', 'kg', 12.50, 320, 'Versão leve: 3 tesouras Warren (alt. 0,45 m) no lugar de 5 treliças + 7 tesouras — 320 kg no módulo'),
      T('est_telha_sf', 'contêineres', 'Telha sanduíche (SF + sobre-telhado)', 'Kingspan / Isolmate — EPS 50 mm ou PU 100 mm', 'm²', 185.00, (c) => (c.layout.summary.steelArea + c.layout.summary.containersArea) * 1.15, 'Mercado: EPS 50 mm R$ 90–150/m² · PU R$ 120–250/m²'),
      T('est_sf_paraf', 'contêineres', 'Parafusos autobrocantes Ø 4,8×19 mm', 'Aço zincado, cabeça sextavada', 'un', 0.85, 1400, '≈ 1.400 un no módulo SF (estrutura leve)'),
      T('est_sf_fita', 'contêineres', 'Fita de contraventamento 50×0,95 mm', 'Chapa de aço galvanizado', 'm', 9.50, 20, 'Contraventamento em X (20 m na versão leve)'),
      T('est_sf_tercas', 'contêineres', 'Porcas, arruelas e conectores/perfil U', 'Aço zincado', 'jogo', 480.00, 1, 'Estimate'),
      T('est_sapatas_sf', 'contêineres', 'Sapatinhas de apoio do SF (2 pontos)', 'Chapa + perfil + chumbamento', 'un', 320.00, 2, 'Etapa 2 · apoio da borda direita'),
      T('est_piso_deck', 'contêineres', 'Steel Deck MF-50 (laje do piso central)', 'Chapa galvanizada 0,95 mm', 'm²', 167.91, 17.50, 'R$ 129,60–167,91/m² (0,80–0,95 mm)'),
      T('est_piso_vigas', 'contêineres', 'Vigas W150 do piso central', 'Perfil W laminado / perfil Ue', 'kg', 11.50, 320, 'Mercado de perfis R$ 8–11,50/kg'),
      T('est_placa_piso', 'contêineres', 'Ripas + placa de piso 40 mm', 'Ripas em madeira + painel de fiberglass/MDF 40 mm', 'm²', 215.00, 17.50, 'Estimativa · alternativa ao steel deck'),

      // ---------- 3. ALVENARIA, MUROS E FECHAMENTO ----------
      T('alu_bloco', 'alvenaria', 'Bloco de concreto 14×19×39 cm', 'Concreto aparente — retrace', 'milheiro', 5950.00, (c) => Math.ceil((2 * (L.L + L.W) - L.GATE.width) * L.WALL_H * 13.5 / 1000), '≈ 13,5 blocos/m² · R$ 5,95/un (333obra/Loja Nacional)'),
      T('alu_cimento', 'alvenaria', 'Cimento para argamassa de assentamento', 'CP II-32 (saco 50 kg)', 'saco', 64.50, (c) => Math.ceil(((2 * (L.L + L.W) - L.GATE.width) * L.WALL_H * 13.5 * 0.012) + 25), '≈ 0,4 saco/m² de bloco'),
      T('alu_areia', 'alvenaria', 'Areia para argamassa e reboco', 'Areia média', 'm³', 130.00, (c) => Math.ceil(((2 * (L.L + L.W) - L.GATE.width) * L.WALL_H * 0.04) + 3), 'SINAPI set/2026 R$ 130/m³'),
      T('alu_pilar', 'alvenaria', 'Pilares e cintas (concreto + armadura)', 'Concreto fck 25 + vergalhão CA-50', 'm', 185.00, (c) => Math.ceil((2 * (L.L + L.W) - L.GATE.width)), '~1 pilar a cada 2,5 m · não está no orçamento (lá o muro é R$ 300/m²)'),
      T('alu_reboco', 'alvenaria', 'Reboco dos dois lados do muro', 'Argamassa + pintura de acabamento', 'm²', 62.00, (c) => Math.ceil(((2 * (L.L + L.W) - L.GATE.width) * L.WALL_H) * 2), 'Reboco representa ~1/3 do custo do muro'),
      T('alu_fundacao', 'alvenaria', 'Fundação do muro (baldrame + brocas)', 'Concreto fck 15 + escavação', 'm', 165.00, (c) => Math.ceil((2 * (L.L + L.W) - L.GATE.width)), 'Cotação local · não entra no orçamento (R$ 300/m² do muro)'),
      T('alu_portao', 'alvenaria', 'Portão de correr 4,40 m + motor + trilho', 'Kit motor PPA 2.000 kg (R$ 1.451,70) + trilho + tela', 'vb', 6800.00, 1, 'Motor 2.000 kg R$ 1.451,70 (ML)'),
      T('alu_fechamento', 'alvenaria', 'Fechamento lateral e muretes de contenção', 'Alvenaria + pilares', 'm', 320.00, 18, 'Cotação local'),
      T('alu_calha', 'alvenaria', 'Calha metálica galvanizada 30 cm', 'Calha + CONDUTE + fixadores', 'm', 38.00, (c) => c.plumb.totalGuttersM, 'NBR 10844 · ~38,5 m de calha'),
      T('alu_telhado_fib', 'alvenaria', 'Telha de fibrocimento (telhado do depósito/garagem)', 'Eternit 6 mm ou amianto alternativo', 'm²', 52.00, 40, 'Mercado R$ 45–65/m²'),

      // ---------- 4. DRYWALL, ISOLAMENTO E FORRO ----------
      T('dry_placa_st', 'drywall', 'Placa de drywall ST (standard) 12,5 mm', 'Knauf — 1,20 × 2,40 m (rend. 2,88 m²)', 'chapa', 84.82, (c) => Math.ceil(174 / 2.88), 'ML loja oficial Knauf R$ 84,82/chapa'),
      T('dry_placa_ru', 'drywall', 'Placa de drywall RU (resistente à umidade) 15 mm', 'Knauf RU — banheiros e cozinha', 'chapa', 118.00, (c) => Math.ceil(38 / 2.88), 'Banhos: parede RU 15 mm'),
      T('dry_laminha', 'drywall', 'Lã de rocha (isolamento acústico/térmico)', 'Owens Corning / Isover / Rockwool — manta 50 mm', 'm²', 18.50, 174, 'ML: manta 50 mm ~R$ 8–15/m² ·_isoacoustic 174 m²'),
      T('dry_perfil', 'drywall', 'Perfis de drywall (montante 70 + guia)', 'Knauf galvanizado — 70 mm', 'm', 12.90, 520, 'Para 174 m² de forro/parede'),
      T('dry_fita', 'drywall', 'Fita de papel para juntas', 'Knauf / Placo — 120 m', 'un', 62.00, 12, 'ML: fita 48 mm R$ 39,90 (papeleadas)'),
      T('dry_massa', 'drywall', 'Massa corrida para drywall (25 kg)', 'Placo / Knauf', 'un', 78.00, 10, 'ML: massa pronta 6 kg R$ 45–60'),
      T('dry_parafuso', 'drywall', 'Parafuso para drywall 25×4,0 mm', 'Aço fosfatizado, caixa 1.000 un', 'cx', 95.00, 4, '≈ 25 un/m² de placa'),
      T('dry_trena', 'drywall', 'Fita de borda / cantoneira metálica', 'Para cantos e arremates', 'm', 6.50, 60, ''),
      T('dry_spu', 'drywall', 'Massa acrylic / selador de base (container)', 'Coral / Coralista', 'L', 21.90, 12, 'Selador para superfície de contêiner'),
      T('dry_cantoneira', 'drywall', 'Cantoneira de drywall /cantos', 'Perfil metálico 50×50', 'm', 8.90, 40, ''),

      // ---------- 5. ELÉTRICA — QDC E PROTEÇÕES ----------
      T('qdc_quadro', 'qdc', 'QDC de embutir 24 módulos DIN + barramento', 'Pial Legrand / Schneider / Krona — barramento cobre 100 A', 'un', 884.00, 1, 'ML: R$ 197 (PVC básico) a R$ 884 (Tigre 64 disj)'),
      T('qdc_dps', 'qdc', 'DPS Classe II 275 V / 45 kA', 'Pial Legrand / Clamper / Steck', 'un', 189.00, 2, 'ML: DPS 40 kA R$ 37,99 a R$ 189'),
      T('qdc_idr', 'qdc', 'IDR geral 63 A / 30 mA (bipolar)', 'Pial Legrand / Schneider', 'un', 196.00, 1, 'ML: IDR 2p 25 A R$ 60 a R$ 196'),
      T('qdc_disj', 'qdc', 'Disjuntores DIN (curva C, 1P e 2P)', 'Schneider / Tramontina / Steck', 'un', 28.50, 18, 'ML: R$ 17,91 (Tramontina) a R$ 33,26 (Steck)'),
      T('qdc_medidor', 'qdc', 'Medidor de energia bifásico + caixa de medição', 'Pial / Eletrobras', 'un', 420.00, 1, ''),
      T('qdc_atrator', 'qdc', 'Contator/relé de comando e campainha', 'Pial Legrand', 'un', 145.00, 1, ''),
      T('qdc_hastes', 'qdc', 'Hastes Copperweld Ø 5/8" × 2,40 m (aterramento)', '3 hastes + conector + caixa de inspeção', 'un', 165.00, 3, 'NBR 5410 · BEP dos 2 contêineres'),
      T('qdc_cabo_terra', 'qdc', 'Cabo de terra (verde/amarelo) 6 mm² e 16 mm²', 'Flexível 750 V', 'm', 9.80, 40, 'BEP + aterramento'),
      T('qdc_cabo_terra_16', 'qdc', 'Cabo de terra 16 mm² (ramal de entrada)', 'Flexível 750 V', 'm', 14.50, 30, ''),
      T('qdc_quadro_gar', 'qdc', 'Quadro de distribuição da garagem', 'Sobrepor 12 disjuntores', 'un', 320.00, 1, ''),
      T('qdc_fusivel', 'qdc', 'Fusíveis HRC / porta-fusível', 'Pial Legrand', 'un', 68.00, 2, ''),
      T('qdc_sinalizacao', 'qdc', 'Sinalização de quadro (etiquetas, porta,Documentation)', 'Plaquinha + porta transparente', 'un', 95.00, 1, ''),

      // ---------- 6. CABOS, ELETRODUTOS E CANALETAS ----------
      T('cab_canaleta', 'cabos', 'Canaleta de PVC para embutir (perfiladas)', '20×20 mm, 2,40 m — kit 20 un', 'un', 22.90, 12, 'Distribuição aparente nos contêineres'),
      T('cab_caixa_p', 'cabos', 'Caixa de passagem / caixa de embutir 4×4', 'PVC ou aço galvanizado', 'un', 18.90, 20, ''),
      T('cab_conector', 'cabos', 'Conectores de Cabo (terminal) 2,5/4/6 mm²', 'Bipartido /압ão', 'un', 3.20, 60, ''),
      T('cab_fita_isol', 'cabos', 'Fita isolante 19 mm', '3M / Asea', 'un', 12.90, 4, ''),
      T('cab_fita_crepe', 'cabos', 'Fita crepe para pintura', '3M', 'un', 9.90, 4, ''),
      T('cab_etiqueta', 'cabos', 'Etiquetas de identificação de circuito', 'Bobina numérica', 'un', 28.00, 2, ''),

      // ---------- 7. TOMADAS, INTERRUPTORES E ILUMINAÇÃO ----------
      T('tom_modulo_tug', 'tomadas', 'Módulo de tomada 2P+T 10 A (branco)', 'Pial Legrand (linha Pial) / Schneider Moduloh — ref. 402401', 'un', 34.90, (c) => c.elec.totalTugs, 'Marca de referência: Pial Legrand'),
      T('tom_modulo_tug20', 'tomadas', 'Módulo de tomada 2P+T 20 A (branco)', 'Pial Legrand / Schneider', 'un', 39.90, (c) => Math.max(2, c.elec.totalTugs - 8), 'Cozinha, escritório e garagem (C4/C5)'),
      T('tom_modulo_tue', 'tomadas', 'Módulo de tomada 2P+T 20 A (dedicada, ar-condicionado)', 'Pial Legrand — TUE 20 A', 'un', 42.00, (c) => c.elec.totalTues, 'Circuito C9/C10 (splits)'),
      T('tom_placa', 'tomadas', 'Placa de cobertura 4×2 / 4×4 (tomadas)', 'Pial Legrand / Simon — Enhance', 'un', 18.90, (c) => Math.ceil((c.elec.totalTugs + c.elec.totalTues) * 1.15), ''),
      T('tom_suporte', 'tomadas', 'Caixa de embutir para módulo', 'Pial Legrand 4×2', 'un', 12.50, (c) => Math.ceil((c.elec.totalTugs + c.elec.totalTues) * 1.1), ''),
      T('int_modulo', 'tomadas', 'Módulo de interruptor 10 A (1 tecla)', 'Pial Legrand / Simon / Schneider', 'un', 27.90, 12, 'Iluminação e ventilação'),
      T('int_modulo_duplo', 'tomadas', 'Módulo de interruptor 2 teclas', 'Pial Legrand', 'un', 38.90, 6, ''),
      T('int_modulo_20a', 'tomadas', 'Módulo de interruptor 20 A (tomada de chuveiro/cooktop)', 'Pial Legrand / Schneider', 'un', 45.00, 4, 'C6/C7/C8'),
      T('int_tom_mod', 'tomadas', 'Módulo tomada + interruptor (combo)', 'Pial Legrand', 'un', 58.00, 4, ''),
      T('int_campainha', 'tomadas', 'Campainha musical / chime', 'Pial Legrand', 'un', 42.00, 1, ''),
      T('int_sensor', 'tomadas', 'Sensor de presença para hall', 'Positiv / Intelbras', 'un', 78.00, 2, ''),
      T('tom_smart', 'tomadas', 'Módulo de tomada inteligente Wi-Fi', 'Positiv / Intelbras — 16 A', 'un', 89.00, 4, 'Tomadas controladas pelo app'),
      T('ilu_painel', 'tomadas', 'Luminária LED de embutir (12 W / 3000 K)', 'Embeco / Brilia / Philips', 'un', 52.00, (c) => Math.max(12, c.layout.electrical.lights.length), '12 pontos internos (circuito C1)'),
      T('ilu_spot', 'tomadas', 'Spot LED de embutir 6 W (varanda/pátio)', 'Brilia / Embeco', 'un', 39.90, 14, 'Circuito C2 (externo)'),
      T('ilu_refletor', 'tomadas', 'Refletor LED 30 W (muro/garagem)', 'Brilia 30 W 6500 K', 'un', 68.00, 8, ''),
      T('ilu_parede', 'tomadas', 'Arandela/luminária de parede externa', 'Brilia / Embeco', 'un', 95.00, 4, ''),
      T('ilu_fita', 'tomadas', 'Fita LED 12 V com fonte (perfilada)', 'LED CF / Blumenau — 5 m', 'un', 89.00, 4, ''),
      T('ilu_bulbo', 'tomadas', 'Lâmpada/LED bulb (reserva)', 'Osram / Philips', 'un', 12.90, 10, ''),

      // ---------- 8. RJ45, REDE E AUTOMAÇÃO ----------
      T('rj_keystone', 'dados', 'Keystone RJ45 Cat.6 (módulo de rede)', 'Furukawa / Ortrl — Cat.6 blindado, com capa', 'un', 32.90, (c) => Math.max(8, Math.ceil((c.layout.electrical.outlets.filter((o) => o.type === 'TUE' || o.data).length) + 6)), 'Marca de referência: Furukawa Cat.6'),
      T('rj_patchpanel', 'dados', 'Patch panel RJ45 Cat.6 — 24 portas', 'Furukawa / Ortrl — rack 19"', 'un', 389.00, 1, ''),
      T('rj_patchcord', 'dados', 'Patch cord RJ45 Cat.6 (0,5–1,5 m)', 'Furukawa — cores distintas', 'un', 22.90, 12, ''),
      T('rj_switch', 'dados', 'Switch gerenciável 8/16 portas PoE', 'Intelbras / TP-Link / Aruba', 'un', 890.00, 1, 'Circuito C12'),
      T('rj_roteador', 'dados', 'Roteador Wi-Fi 6 (mesh)', 'Intelbras / TP-Link', 'un', 690.00, 2, 'Sala + garagem'),
      T('rj_rack', 'dados', 'Rack de parede 9U +organizador', 'Fixxar / Bras Rack', 'un', 420.00, 1, ''),
      T('rj_cabo', 'dados', 'Cabo de rede UTP Cat.6 blindado', 'Furukawa — rolo 305 m', 'm', 4.90, (c) => (c.elec.routes.find((r) => r.id === 'C12') || { wireTotalM: 120 }).wireTotalM, 'Circuito C12'),
      T('rj_canaleta_dados', 'dados', 'Canaleta de dados 60×40 + tampa', 'PVC', 'm', 32.00, 30, ''),
      T('auto_cam', 'dados', 'Câmera IP PoE Full HD (domo/bullet)', 'Intelbras / Hikvision', 'un', 389.00, 4, 'Portão, varanda, pátio e quintal'),
      T('auto_nvr', 'dados', 'NVR / gravador PoE 4 canais', 'Intelbras / Dahua', 'un', 890.00, 1, ''),
      T('auto_hub', 'dados', 'Hub Zigbee/Matter (Home Assistant)', 'Sonoff / Xiaomi', 'un', 350.00, 1, ''),
      T('auto_fechadura', 'dados', 'Fechadura digital biométrica', 'Intelbras / Papaiz', 'un', 1_290.00, 1, 'Porta principal'),
      T('auto_rele', 'dados', 'Módulo relé Wi-Fi (portão)', 'Positiv / Sonoff', 'un', 95.00, 1, ''),
      T('auto_sensor_agua', 'dados', 'Sensor de vazamento de água', 'Positiv / Eve', 'un', 129.00, 3, 'Cozinha, despensa e banho suíte'),
      T('auto_presenca', 'dados', 'Sensor de presença (closet/banhos)', 'Sonoff / Aqara', 'un', 79.00, 3, ''),
      T('auto_smart', 'dados', 'Interruptor inteligente touch (Zigbee/Wi-Fi)', 'Positiv / Sonoff', 'un', 95.00, 8, 'Cenas: cinema, noite, chegando'),

      // ---------- 9. ENCANAMENTO — ÁGUA FRIA ----------
      T('agua_pvc25', 'agua', 'PVC soldável Ø 25 mm (água fria)', 'Manning / Apex / Policor — barra 6 m', 'm', 9.80, (c) => { const s = c.plumb.segments.find((x) => x.id === 'P1'); return s ? s.totalM : 60; }, 'NBR 5626 · ~R$ 9,80/m'),
      T('agua_pvc20', 'agua', 'PVC soldável Ø 20 mm (ramais)', 'Manning / Apex', 'm', 6.40, (c) => { const s = c.plumb.segments.find((x) => x.id === 'P4'); return s ? s.totalM : 40; }, 'NBR 5626'),
      T('agua_pvc32', 'agua', 'PVC soldável Ø 32 mm (barrilete/torre)', 'Manning / Apex', 'm', 14.50, (c) => { const s = c.plumb.segments.find((x) => x.id === 'P2'); return s ? s.totalM : 20; }, 'NBR 5626'),
      T('agua_conexoes', 'agua', 'Conexões PVC (curvas, T, reduções)', 'Manning / Apex — kit sortido', 'un', 22.00, 2, 'Para toda a linha'),
      T('agua_colares', 'agua', 'Colares de fixação e abraçadeiras', 'Aço galvanizado / PVC', 'un', 4.90, 40, ''),
      T('agua_registro_gaveta', 'agua', 'Registro de gaveta 3/4" e 1"', 'Della Giustina / Blukit', 'un', 68.00, 4, 'RG geral + registros de ponto'),
      T('agua_registro_bola', 'agua', 'Registro de esfera 1/2"', 'Blukit / Della Giustina', 'un', 32.90, 6, ''),
      T('agua_barrilete', 'agua', 'Barrilete Ø 32 mm + lion (adaptador)', 'PVC + latão', 'un', 48.00, 1, 'Saída da torre'),
      T('agua_hidrometro', 'agua', 'Hidrômetro + caixa de proteção', 'Pial / Sanepar / Brassalert', 'un', 285.00, 1, 'Entrada da rua'),
      T('agua_valvula', 'agua', 'Válvula de retenção e sifão de caixa d’água', 'Blukit', 'un', 39.90, 2, ''),
      T('agua_suporte_torre', 'agua', 'Torre metálica H 4,50 m + base', 'Galvanizada com parafusos', 'un', 1_850.00, 1, 'Inclui uninstalação'),
      T('agua_caixa2000', 'agua', 'Caixa d’água 2.000 L (polietileno)', 'Fortlev / Vandelli — com tampa e parafusos', 'un', 1_250.00, 1, 'ML: R$ 1.055–1.364'),
      T('agua_fita_veda', 'agua', 'Fita veda-rosca + cola PVC + estopa', 'Tealon / Af-on', 'un', 18.90, 3, ''),
      T('agua_ppr', 'agua', 'Tubo PPR Ø 22 mm (opcional água quente)', 'Aquatherm / Vicqa', 'm', 13.90, 15, 'Opcional: boiler solar 200 L ou aquecedor a gás'),

      // ---------- 10. ESGOTO, FOSSA E DRENAGEM ----------
      T('esg_pvc100', 'esgoto', 'PVC esgoto Ø 100 mm (coletor principal)', 'Manning / Apex — série normal', 'm', 16.90, (c) => { const s = c.plumb.segments.find((x) => x.id === 'P5'); return s ? s.totalM : 70; }, 'NBR 8160 · caimento 1%'),
      T('esg_pvc50', 'esgoto', 'PVC esgoto Ø 50 mm (ramais e ventilação)', 'Manning / Apex', 'm', 9.40, (c) => { const s = c.plumb.segments.find((x) => x.id === 'P6'); return s ? s.totalM : 35; }, 'NBR 8160'),
      T('esg_pvc40', 'esgoto', 'PVC esgoto Ø 40 mm (ventilação)', 'Manning / Apex', 'm', 7.60, (c) => 12, 'NBR 8160'),
      T('esg_conexoes', 'esgoto', 'Conexões de esgoto (curvas 45°/90°, T, reduções)', 'Manning / Apex', 'un', 24.00, 2, ''),
      T('esg_ci', 'esgoto', 'Caixa de inspeção Ø 100 cm (CI-1, CI-2, CI-3)', 'PVC ou concreto — tampa com vedação', 'un', 285.00, 3, 'Caimento 1,5% até a fossa'),
      T('esg_cg', 'esgoto', 'Caixa de gordura 42 L com cesto', 'Metasul / Herc', 'un', 149.90, 1, 'ML: 42 L com cesto R$ 59,99 · 18 L Tigre R$ 287,99'),
      T('esg_fossa', 'esgoto', 'Biodigestor 1.500 L (Fortlev/Fibromar)', 'Fortlev Biodigestor 1.500 L/dia + leito de secagem', 'un', 3_287.35, 1, 'ML: R$ 2.574–2.987 (kit com sumidouro ~R$ 3.500)'),
      T('esg_sumidouro', 'esgoto', 'Sumidouro + filtro anaeróbio', 'Bloco de concreto +Brita + tampa', 'un', 950.00, 1, 'Na frente do terreno (acesso do limpa-fossa)'),
      T('esg_sifao', 'esgoto', 'Sifão/ralo de box e ralo deBanheiro', 'Deca / Metalubor', 'un', 68.00, 3, ''),
      T('esg_pluvial100', 'esgoto', 'PVC Ø 100 mm (drenagem pluvial até a sarjeta)', 'Manning / Apex', 'm', 16.90, (c) => { const s = c.plumb.segments.find((x) => x.id === 'P7'); return s ? s.totalM : 50; }, 'NBR 10844'),
      T('esg_grelha', 'esgoto', 'Grelha de ralo (alumínio/ferro fundido)', 'Fundição / Alumínio 30×60', 'un', 89.00, 4, ''),
      T('esg_cinta_v', 'esgoto', 'Fita de tapa de fossa e poço de visitação', 'Concreto pré-moldado', 'un', 320.00, 1, ''),

      // ---------- 11. BANHO, COZINHA E METAIS ----------
      T('ban_box', 'banho', 'Box de vidro com ferragens (casa completa)', 'Fechadura, dobradiças e perfil em aço inox', 'un', 1_450.00, 2, 'Kit instalado R$ 900–1.600 (Midiamax/Trends 2026)'),
      T('ban_vidro', 'banho', 'Vidro temperado 8 mm (box e divisórias)', 'Vidro temperado 8 mm', 'm²', 296.64, 12, 'Compra pública: R$ 296,64/m² (8 mm) · 6 mm R$ 225,54'),
      T('ban_louca_vaso', 'banho', 'Vaso sanitário com caixa acoplada', 'Deca / Roca / Celmaq', 'un', 780.00, 2, 'Banho suíte + banho social'),
      T('ban_lavatorio', 'banho', 'Lavatório com gabinete e Stone', 'Deca / Roca', 'un', 690.00, 2, ''),
      T('ban_metais', 'banho', 'Misturadores e chuveiros (Deca ou Lorenzetti)', 'Deca / Lorenzetti — ducha de 12 ou 16 células', 'un', 420.00, 3, ''),
      T('ban_torneira', 'banho', 'Torneiras de bancada (cozinha e lavabos)', 'Deca / Docol / Lorenzetti', 'un', 289.00, 4, ''),
      T('ban_duplex', 'banho', 'Ducha elétrica 5.500/6.800 W', 'Atac / Mondial / Shower', 'un', 690.00, 2, 'Circuitos C7 e C8'),
      T('ban_bancada', 'banho', 'Bancada de granito (cozinha e banheiro)', 'Granito São Gabriel / Nacional', 'm²', 620.00, 3, 'VistoBRA: bancada de cozinha R$ 1.250–1.815'),
      T('ban_cuba', 'banho', 'Cuba de inox para pia de preparo', 'Tramontina / Bertel', 'un', 420.00, 1, ''),
      T('ban_piso_banho', 'banho', 'Porcelanato acetinado (banhos)', '40×40 ou 60×60', 'm²', 135.00, 16, 'ML porcelanato autocolante R$ 103–159/m²'),
      T('ban_espelho', 'banho', 'Espelho 5 mm com borda', 'Vidro temperado / espelho prata', 'm²', 145.00, 3, ''),
      T('ban_ventilador', 'banho', 'Ventilador de teto / exaustor', 'Arno / Ventisol', 'un', 189.00, 2, ''),

      // ---------- 12. PISO, REVESTIMENTO E RODAPÉ ----------
      T('pis_vinilico', 'piso', 'Piso vinílico click (régua)', 'Tubrax / Bonterra / Ducol — 2,0 mm', 'm²', 119.90, (c) => c.layout.summary.coveredInternalArea, 'ML: R$ 46,90–129,90/m²'),
      T('pis_porcelanato', 'piso', 'Porcelanato (alternativa ao vinílico)', '60×60 ou 45×45', 'm²', 155.00, (c) => c.layout.summary.coveredInternalArea, 'ML: R$ 103,56–159,84/m²'),
      T('pis_argamassa', 'piso', 'Argamassa de assentamento (piso)', 'AC-II / AC-III', 'm²', 32.00, (c) => c.layout.summary.coveredInternalArea, ''),
      T('pis_manta', 'piso', 'Manta/ manta isolante para piso', 'Manta de polietileno 5 mm', 'm²', 18.90, (c) => c.layout.summary.coveredInternalArea, ''),
      T('pis_rodape', 'piso', 'Rodapé e perfis de acabamento', 'MDF / PVC — kit', 'm', 22.00, 60, ''),
      T('pis_lixa', 'piso', 'Lixa / massa para nivelamento de piso', 'Norton 120 / Atlas', 'un', 45.00, 4, ''),
      T('pis_limpador', 'piso', 'Limpa-floor / removedor deoxys', 'Produtos de limpeza', 'un', 38.00, 3, ''),

      // ---------- 13. PINTURA E ACABAMENTO ----------
      T('pin_latex', 'pintura', 'Tinta látexfosca (interna)', 'Coral / Coralista / Suvinil — 18 L', 'L', 24.90, (c) => Math.ceil(165 * 0.12), '≈ 12 m² por demão por litro (3 demãos)'),
      T('pin_externa', 'pintura', 'Tinta acrílica (fachada/externa)', 'Coral / Caldas / Suvinil', 'L', 32.90, (c) => Math.ceil(170 * 0.14), ''),
      T('pin_massa_corrida', 'pintura', 'Massa corrida (interna)', 'Coral / Atlassic / Cargill', 'L', 14.90, (c) => Math.ceil(165 * 0.08), ''),
      T('pin_selador', 'pintura', 'Selador/fixador de base', 'Coral / Neon', 'L', 26.90, 4, ''),
      T('pin_primer', 'pintura', 'Primer epóxi / manta de PVC (containers)', 'Suvinil / Resinas AG', 'L', 69.44, 8, 'Compatível com a pintura PU'),
      T('pin_rolo', 'pintura', 'Rolo de pintura + bandeja + lixas', 'Atlas / Condor', 'un', 48.00, 2, ''),
      T('pin_lixa', 'pintura', 'Lixa 120/220/400 (lote)', 'Norton / 3M', 'un', 12.90, 8, ''),
      T('pin_fita_pint', 'pintura', 'Fita crepe + plástico de proteção', '3M', 'un', 19.90, 3, ''),
      T('pin_esmalte', 'pintura', 'Esmalte sintético (portas/metal)', 'Suvinil / Coral', 'L', 38.00, 3, ''),
      T('pin_piso_epoxi', 'pintura', 'Tinta epóxi para piso (varanda)', 'Resinas AG', 'L', 69.44, 6, ''),

      // ---------- 14. MARCENARIA E FERRAGENS ----------
      T('mar_mdf', 'marcenaria', 'MDF cru 18 mm (armários, closet, Ilha)', 'Eucatex / Duratex / Nacional', 'm²', 185.00, 14, ''),
      T('mar_mdf_laminado', 'marcenaria', 'MDF laminado / amêndoa (portas)', 'Duratex / Fenix', 'm²', 245.00, 6, ''),
      T('mar_puxador', 'marcenaria', 'Puxadores de perfil (alumínio/perfil)', 'FGV / Metal)', 'un', 42.00, 24, ''),
      T('mar_dobradica', 'marcenaria', 'Dobradiças de amortecimento', 'Hettich / Blum', 'un', 32.00, 18, ''),
      T('mar_corredica', 'marcenaria', 'Corrediças para gavetas', 'Hettich / Blum — 45 cm', 'un', 95.00, 12, ''),
      T('mar_dobradica_piano', 'marcenaria', 'Dobradiças de piano / dobradiça de aço inox', 'Aço inox', 'un', 18.00, 8, ''),
      T('mar_ferragem_espelho', 'marcenaria', 'Suporte de espelho e cantoneira', 'Aço zincado', 'un', 9.90, 12, ''),
      T('mar_porta_ripada', 'marcenaria', 'Porta ripada de madeira (cozinha/banho)', 'Madeira maciça ripada', 'm²', 620.00, 4, ''),
      T('mar_bancada_ilha', 'marcenaria', 'Bancada da ilha central (chapeira + inox)', 'Madeira + inox 304', 'un', 2_450.00, 1, ''),
      T('mar_closet', 'marcenaria', 'Closet (módulos + prateleiras + cabide)', 'MDF 18 mm', 'un', 3_200.00, 1, ''),
      T('mar_escritorio', 'marcenaria', 'Mesa de escritório (2 lugares)', 'MDF + steel frame', 'un', 1_150.00, 1, ''),
      T('mar_louca_pano', 'marcenaria', 'Acessórios de armário (puxadores, dobradiças, gás)', 'Dobradças/amortecidas', 'un', 320.00, 1, ''),
      T('mar_mesa_l', 'marcenaria', 'Mesa em L (2 gabinetes do escritório)', 'MDF 18 mm + steel frame', 'un', 1_150.00, 2, 'Uma mesa em L por gabinete'),
      T('mar_divisoria_escritorio', 'marcenaria', 'Divisória do Escritório (drywall 1,20 m + vidro 1,00 m)', 'Montantes Knauf + placa ST + vidro temperado', 'm²', 780.00, 2.88, 'Largura 1,44 m · vidro 1,00 m acima do drywall'),
      T('mar_porta_ti', 'marcenaria', 'Porta de madeira maciça opaca (Sala de TI)', 'Madeira maciça 0,90×2,10 + batente + maçaneta', 'un', 1_250.00, 1, 'Única saída da Sala de TI pro Pátio'),
      T('ti_rack', 'dados', 'Rack de parede 19" 42U (Sala de TI)', 'Aço galvanizado + portas de tela perfurada', 'un', 1_850.00, 1, 'Home Lab · 4 servers + NAS'),
      T('ti_nobreak', 'dados', 'Nobreak 3 kVA online (rack de TI)', 'APC / NHS / Sindora', 'un', 3_900.00, 1, 'Circuito C12 dedicado'),
      T('ti_split', 'tomadas', 'Split 9.000 BTUs inverter (Sala de TI)', 'LG / Samsung / Daikin', 'un', 3_400.00, 1, 'Controle térmico do home lab'),
      T('ti_bancada', 'marcenaria', 'Bancada de trabalho TI + bancada de reparos', 'MDF 18 mm + tampo antiderrapante', 'un', 1_900.00, 1, 'Alicate de solda, oscilloscópio e ferramentas'),

      // ---------- 15. PÁTIO, VARANDA E PAISAGISMO ----------
      T('ext_deck', 'externa', 'Deck de madeira da varanda', 'Cumaru / ipê / deck de compósito', 'm²', 320.00, (c) => c.layout.summary.deckArea + 12, ''),
      T('ext_pilar', 'externa', 'Pilares de madeira da varanda', 'Sambaíba / eucalipto tratado', 'un', 620.00, 4, ''),
      T('ext_pavers', 'externa', 'Paver sextavado (acesso e passeio)', 'Piso intertravado de concreto', 'm²', 145.00, 28, 'Material R$ 24,50–99,90/m² + base/instalação'),
      T('ext_grama', 'externa', 'Grama sodada / em placas', 'Grama Bahia / Colonial', 'm²', 12.00, 120, 'SINAPI 060386: R$ 12/m²'),
      T('ext_muda', 'externa', 'Muda de árvore ornamental', 'Aroeira / ipê / jacarandá — H ≥ 1 m', 'un', 95.70, 3, 'SINAPI 00000358: R$ 63,79–127,58/un'),
      T('ext_arbusto', 'externa', 'Arbustos e paisagismo', 'Mudas nativas + terra vegetal', 'un', 35.00, 12, ''),
      T('ext_terra', 'externa', 'Terra vegetal', 'Fertilizada', 'm³', 95.00, 6, ''),
      T('ext_led', 'externa', 'Luminária de jardim / poste LED', 'Brilia / Orlight', 'un', 129.00, 8, ''),
      T('ext_cascata', 'externa', 'Reservatório e bombas da cascata', 'Bomba submersa + reservatório 500 L', 'un', 890.00, 1, 'Cotação local'),
      T('ext_pergola', 'externa', 'Pérgola em madeira tratada', 'Madeira tratada + parafusos inox', 'm²', 420.00, 7.70, ''),
      T('ext_cerca', 'externa', 'Cerca metálica / tela de contenção', 'Tela com postes', 'm', 185.00, 20, ''),
      T('ext_gate_motor', 'externa', 'Kit motor do portão (se não incluso no item 3)', 'PPA 2.000 kg', 'un', 1_451.70, 1, 'Evita duplicar: já incluso no portão'),

      // ---------- 16. FERRAMENTAS, EPI E LIMPEZA ----------
      T('fer_eletrica', 'ferramentas', 'Kit de ferramentas elétricas', 'Bosch/ Makita — furadeira, parafusadeira, disco de corte', 'un', 1_850.00, 1, ''),
      T('fer_ferramenta_mao', 'ferramentas', 'Ferramentas de mão (alicate, chave, nível, trena)', 'Tramontina / Gedore', 'un', 650.00, 1, ''),
      T('fer_solda', 'ferramentas', 'Equipamento de solda MIG/TIG para os cortes', 'ESAB / Fronius — maço e máscara', 'un', 2_400.00, 1, ''),
      T('fer_serralheria', 'ferramentas', 'Disco de corte / esmeril / broca', 'Norton / Nxt', 'un', 280.00, 1, ''),
      T('fer_andaime', 'ferramentas', 'Andaime tubular (aluguel)', 'Aluguel de andaime modular', 'm²', 22.00, 60, ''),
      T('fer_epi', 'ferramentas', 'EPI (capacete, luva, bota, óculos, protetor auricular)', 'Brady / Safety', 'un', 480.00, 4, ''),
      T('fer_bomba_agua', 'ferramentas', 'Bomba de água / motobomba', 'Schneider / Pedrollo', 'un', 690.00, 1, ''),
      T('fer_gerador', 'ferramentas', 'Gerador de energia (obra)', 'Bailly / Toyama', 'un', 2_800.00, 1, 'Opcional'),
      T('lim_lixo', 'ferramentas', 'Caçamba / entulho (remoção)', 'Locação de caçamba 20 m³', 'un', 320.00, 2, ''),
      T('lim_agua', 'ferramentas', 'Água de obra / limpeza final', 'Caminhão pipa', 'un', 180.00, 2, ''),
      T('lim_equip', 'ferramentas', ' EPI e limpeza de obra (insumos)', 'Detergente, saco de lixo, água sanitária', 'un', 150.00, 2, ''),
    ];
  }

  // ======================= CATÁLOGO DINÂMICO (PROJETOS FREE_CAD) =======================
  const CATEGORIAS_PROJETO = [
    { id: 'terreno', nome: '1 · Terreno, muros e implantação', icone: '⛏️' },
    { id: 'estrutura_paredes', nome: '2 · Estrutura, paredes e composições', icone: '🧱' },
    { id: 'esquadrias', nome: '3 · Esquadrias, portas e janelas', icone: '🚪' },
    { id: 'pisos_acabamentos', nome: '4 · Pisos, forros e acabamentos', icone: '🎨' },
    { id: 'mobiliario', nome: '5 · Mobiliário e equipamentos', icone: '🛋️' },
  ];

  const PROJECT_STAGE_BY_NUM = {
    1: 'terreno',
    2: 'estrutura_paredes',
    3: 'esquadrias',
    4: 'pisos_acabamentos',
    5: 'mobiliario',
  };

  function buildProjectComprasCatalog(projectQuantities, projectCost, estadoMap) {
    if (
      !projectQuantities ||
      projectQuantities.isEmpty ||
      !Array.isArray(projectQuantities.items) ||
      projectQuantities.items.length === 0
    ) {
      return [];
    }

    const estado = estadoMap && typeof estadoMap === 'object' ? estadoMap : {};
    const costByKey = {};
    if (projectCost && Array.isArray(projectCost.items)) {
      for (const ci of projectCost.items) {
        if (!ci) continue;
        const key = ci.itemKey || ci.priceKey || ci.id;
        if (key) costByKey[key] = ci;
      }
    }

    const validCatIds = new Set(CATEGORIAS_PROJETO.map((c) => c.id));
    const flat = [];

    for (const item of projectQuantities.items) {
      if (!item || !item.itemKey) continue;
      const costItem = costByKey[item.itemKey] || null;
      const catId = validCatIds.has(item.stageId)
        ? item.stageId
        : (PROJECT_STAGE_BY_NUM[item.stage] || 'estrutura_paredes');

      let unitPrice = 0;
      if (costItem && costItem.unitPrice !== undefined && costItem.unitPrice !== null && Number.isFinite(Number(costItem.unitPrice))) {
        unitPrice = Number(costItem.unitPrice);
      } else if (item.unitPrice !== undefined && item.unitPrice !== null && Number.isFinite(Number(item.unitPrice))) {
        unitPrice = Number(item.unitPrice);
      }

      const obsParts = [];
      if (item.role && item.role !== item.spec) obsParts.push(String(item.role));
      if (item.sourceInfo) obsParts.push(String(item.sourceInfo));
      else if (item.dataSource) obsParts.push(String(item.dataSource));
      if (costItem && costItem.source && !obsParts.includes(String(costItem.source))) {
        obsParts.push(String(costItem.source));
      }
      const sourceInfo = obsParts.join(' · ');

      const st = estado[item.itemKey];
      const requiredQty = Number.isFinite(Number(item.finalQuantity)) ? Number(item.finalQuantity) : (Number(item.purchaseQuantity) || 0);
      const supplierConfirmed = (st && st.fornecedor ? String(st.fornecedor).trim() : '') || (costItem && costItem.supplier) || null;
      const supplierUrl = (st && st.link ? String(st.link).trim() : '') || (costItem && costItem.supplierUrl) || null;
      const consultedAt = (st && st.consultedAt ? String(st.consultedAt).trim() : '') || (costItem && costItem.consultedAt) || null;

      const buyItem = {
        id: item.itemKey,
        cat: catId,
        nome: item.name || item.itemKey,
        spec: item.spec || item.commercialUnit || '',
        un: item.commercialUnit || item.unit || 'un',
        requiredQty,
        requiredUnit: item.unit || item.commercialUnit || 'un',
        commercialPack: item.commercialUnit || item.unit || 'un',
        packCount: Number.isFinite(Number(item.purchaseQuantity)) ? Number(item.purchaseQuantity) : 0,
        preco: unitPrice,
        qty: Number.isFinite(Number(item.purchaseQuantity)) ? Number(item.purchaseQuantity) : 0,
        priceType: costItem ? (costItem.priceType || 'unknown') : 'unknown',
        priceSource: (costItem && costItem.source) || sourceInfo || 'Sem fonte confirmada',
        supplier: supplierConfirmed,
        supplierUrl,
        consultedAt,
        obs: sourceInfo,
      };

      if (st) {
        if (st.qtd !== undefined && st.qtd !== null && st.qtd !== '' && Number.isFinite(Number(st.qtd))) {
          buyItem.qty = Number(st.qtd);
          buyItem.packCount = Number(st.qtd);
        }
        if (st.preco !== undefined && st.preco !== null && st.preco !== '' && Number.isFinite(Number(st.preco))) {
          buyItem.preco = Number(st.preco);
        }
        if (st.nota !== undefined && st.nota !== null && st.nota !== '') {
          buyItem.obsSalvo = String(st.nota);
        }
      }

      flat.push(buyItem);
    }

    if (flat.length === 0) return [];

    const cats = CATEGORIAS_PROJETO
      .map((cat) => ({ cat, itens: flat.filter((i) => i.cat === cat.id) }))
      .filter((c) => c.itens.length > 0);

    return resumoPorCategoria(cats, { estado });
  }

  // ======================= CUSTO POR TÓPICO (Gastos gerais) =======================
  function resumoPorCategoria(categorias, ctx) {
    const estado = (ctx && ctx.estado) || {};
    const res = categorias.map((c) => {
      const itens = c.itens.map((it) => {
        const qty = typeof it.qty === 'function' ? Number(it.qty(ctx)) || 0 : Number(it.qty) || 0;
        const preco = Number(it.preco) || 0;
        const st = estado[it.id] || {};
        const pago = st.pago !== undefined && st.pago !== null && st.pago !== '' ? Number(st.pago) : null;
        const status = st.status || 'pendente';
        const custo = qty * preco;
        const custoPago = pago !== null ? pago : (status === 'comprado' ? custo : 0);
        return Object.assign({}, it, { qty, custo, pago, status, custoPago });
      });
      const previsto = itens.reduce((a, b) => a + b.custo, 0);
      const gasto = itens.reduce((a, b) => a + b.custoPago, 0);
      const comprados = itens.filter((i) => i.status === 'comprado').length;
      return { cat: c.cat, itens, previsto, gasto, comprados, pendentes: itens.length - comprados };
    });
    return res;
  }

  // ================================ UI ====================================
  function esc(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeFilterStatus(val) {
    const s = String(val || 'todos').toLowerCase().trim();
    if (s === 'pendentes' || s === 'pendente') return 'pendente';
    if (s === 'comprados' || s === 'comprado') return 'comprado';
    return 'todos';
  }

  function normalizeSearchText(v) {
    return String(v === undefined || v === null ? '' : v)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  const uiFilterState = {
    searchTerm: '',
    filterStatus: 'todos',
    lastProjectId: undefined,
  };

  // aceita "1.234,56", "1234,56" ou "1234.56"
  function parseNumBR(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isNaN(v) ? null : v;
    let t = String(v).trim().replace(/\s/g, '').replace(/R\$/i, '');
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    const n = Number(t);
    return isNaN(n) ? null : n;
  }

  const fmtQty = (v) => {
    const n = Number(v) || 0;
    return Number.isInteger(n) ? String(n) : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const fmtNumBR = (v) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const fmtBRL = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtNum = (v) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  function renderComprasView(host, ctx, callbacks) {
    if (!host) return;
    const safeCtx = ctx || {};
    const cbs = callbacks || {};
    const categorias = Array.isArray(safeCtx.categorias) ? safeCtx.categorias : [];

    if (!categorias.length) {
      host.innerHTML = `
        <div class="section-grid">
          <div class="card span-2">
            <div class="card-header">
              <h2>🛒 Compras — lista de materiais do projeto</h2>
              ${safeCtx.dbLabel ? `<div class="budget-actions"><span class="tag">${esc(safeCtx.dbLabel)}</span></div>` : ''}
            </div>
            <div class="empty-projects cmp-empty-state" style="margin:14px 0;">
              <div style="font-size:28px;margin-bottom:8px;" aria-hidden="true">🛒</div>
              <p class="cmp-nome" style="font-size:14px;margin:0;line-height:1.6;">Nenhum material na lista de compras deste projeto ainda. Desenhe elementos na Planta 2D para gerar automaticamente os materiais para compra.</p>
            </div>
          </div>
        </div>`;
      return;
    }

    if (safeCtx.projectId !== undefined && safeCtx.projectId !== uiFilterState.lastProjectId) {
      uiFilterState.lastProjectId = safeCtx.projectId;
      if (safeCtx.searchTerm === undefined) uiFilterState.searchTerm = '';
      if (safeCtx.filterStatus === undefined) uiFilterState.filterStatus = 'todos';
    }
    if (safeCtx.searchTerm !== undefined) {
      uiFilterState.searchTerm = String(safeCtx.searchTerm || '');
    }
    if (safeCtx.filterStatus !== undefined) {
      uiFilterState.filterStatus = normalizeFilterStatus(safeCtx.filterStatus);
    }

    const activeSearch = uiFilterState.searchTerm;
    const activeFilter = uiFilterState.filterStatus;

    const totais = categorias.reduce((a, c) => ({
      previsto: a.previsto + c.previsto,
      gasto: a.gasto + c.gasto,
      comprados: a.comprados + c.comprados,
      pendentes: a.pendentes + c.pendentes,
    }), { previsto: 0, gasto: 0, comprados: 0, pendentes: 0 });
    const totalItens = totais.comprados + totais.pendentes;
    const pct = totais.previsto > 0 ? (totais.gasto / totais.previsto) * 100 : 0;

    const resumoRows = categorias.map((c) => `
      <tr>
        <td>${esc(c.cat.icone)} ${esc(c.cat.nome)}</td>
        <td class="nowrap">${c.comprados}/${c.itens.length}</td>
        <td class="nowrap">${fmtBRL(c.previsto)}</td>
        <td class="nowrap"><strong>${fmtBRL(c.gasto)}</strong></td>
        <td class="nowrap">${fmtBRL(c.previsto - c.gasto)}</td>
      </tr>`).join('');

    const isSafeUrl = (u) => typeof u === 'string' && /^https?:\/\//i.test(u.trim());

    const blocoCategoria = (c) => {
      const rows = c.itens.map((it) => {
        const safeId = esc(it.id);
        const searchBlob = normalizeSearchText([c.cat.nome, it.nome, it.spec, it.obs, it.obsSalvo, it.supplier || ''].join(' '));
        const specText = [esc(it.spec || ''), it.obs ? esc(it.obs) : ''].filter(Boolean).join(' · ');
        const reqInfo = it.requiredQty !== undefined
          ? `<div class="cmp-req-meta">Nec.: ${esc(fmtQty(it.requiredQty))} ${esc(it.requiredUnit || '')} · Emb.: ${esc(it.commercialPack || it.un)}</div>`
          : '';
        const srcMeta = it.priceSource
          ? `<div class="cmp-source-meta">${esc(it.priceSource)}${it.consultedAt ? ` · ${esc(it.consultedAt)}` : ''}</div>`
          : '';
        const supBadge = it.supplier
          ? `<div class="cmp-sup-ok">${esc(it.supplier)}${isSafeUrl(it.supplierUrl) ? ` · <a href="${esc(it.supplierUrl)}" target="_blank" rel="noopener noreferrer">Link</a>` : ''}</div>`
          : '<div class="cmp-sup-pending">Pendente de cotação/fornecedor</div>';
        return `
        <tr data-item="${safeId}" data-status="${esc(it.status)}" data-search="${esc(searchBlob)}" class="${it.status === 'comprado' ? 'cmp-ok' : ''}">
          <td><input type="checkbox" class="cmp-check" data-id="${safeId}" ${it.status === 'comprado' ? 'checked' : ''} /></td>
          <td>
            <div class="cmp-nome">${esc(it.nome)}</div>
            <div class="cmp-spec">${specText}</div>
            ${reqInfo}
            ${srcMeta}
          </td>
          <td class="nowrap">${esc(it.un)}</td>
          <td class="nowrap"><input class="cmp-qtd" type="text" inputmode="decimal" data-id="${safeId}" value="${esc(fmtQty(it.qty))}" style="width:76px;" /></td>
          <td class="nowrap"><input class="cmp-preco" type="text" inputmode="decimal" data-id="${safeId}" value="${esc(fmtNumBR(it.preco))}" /></td>
          <td class="nowrap">${fmtBRL(it.custo)}</td>
          <td>
            <select class="cmp-status" data-id="${safeId}">
              <option value="pendente" ${it.status === 'pendente' ? 'selected' : ''}>Pendente</option>
              <option value="parcial" ${it.status === 'parcial' ? 'selected' : ''}>Parcial</option>
              <option value="comprado" ${it.status === 'comprado' ? 'selected' : ''}>Comprado</option>
            </select>
          </td>
          <td class="nowrap"><input class="cmp-pago" type="text" inputmode="decimal" placeholder="0,00" data-id="${safeId}" value="${it.pago === null || it.pago === undefined ? '' : esc(fmtNumBR(it.pago))}" /></td>
          <td>
            ${it.requiredQty !== undefined ? supBadge : ''}
            <div style="display:flex;flex-direction:column;gap:4px;">
              <input class="cmp-fornecedor" type="text" placeholder="Fornecedor" data-id="${safeId}" value="${esc(it.supplier || '')}" style="min-width:120px;" />
              <input class="cmp-link" type="url" placeholder="Link real (https://...)" data-id="${safeId}" value="${esc(it.supplierUrl || '')}" style="min-width:120px;" />
              <input class="cmp-obs" type="text" placeholder="Obs / Nº NF" data-id="${safeId}" value="${esc(it.obsSalvo || '')}" style="min-width:120px;" />
            </div>
          </td>
        </tr>`;
      }).join('');

      return `
        <div class="card cmp-card">
          <div class="card-header">
            <h2>${esc(c.cat.icone)} ${esc(c.cat.nome)}</h2>
            <div class="budget-actions">
              <span class="tag">${c.comprados}/${c.itens.length} comprados</span>
              <span class="tag">previsto ${fmtBRL(c.previsto)}</span>
              <span class="tag tag-warn">pago ${fmtBRL(c.gasto)}</span>
            </div>
          </div>
          <div class="table-wrap">
            <table class="cmp-table">
              <thead>
                <tr><th>✓</th><th>Item / especificação / necessidade</th><th>Embalagem</th><th>Emb. Qtd</th><th>R$ un</th><th>Subtotal</th><th>Status</th><th>Valor pago</th><th>Fornecedor / Link / Obs</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>`;
    };

    host.innerHTML = `
      <div class="section-grid">
        <div class="card span-2">
          <div class="card-header">
            <h2>🛒 Compras — checklist por tópico (banco de dados local)</h2>
            <div class="budget-actions">
              ${safeCtx.dbLabel ? `<span class="tag">${esc(safeCtx.dbLabel)}</span>` : ''}
              <button id="cmpExportCsv" class="tool-btn">Exportar .CSV</button>
              <button id="cmpExportJson" class="mini-btn">Backup .JSON</button>
              <button id="cmpImportJson" class="mini-btn">Restaurar backup</button>
              <button id="cmpReset" class="mini-btn">Limpar checklist</button>
            </div>
          </div>
          <div class="cmp-resumo">
            <div class="cmp-kpis">
              <div class="cmp-kpi"><span>Previsto</span><strong>${fmtBRL(totais.previsto)}</strong></div>
              <div class="cmp-kpi"><span>Já comprado</span><strong class="ok">${fmtBRL(totais.gasto)}</strong></div>
              <div class="cmp-kpi"><span>A comprar</span><strong class="warn">${fmtBRL(totais.previsto - totais.gasto)}</strong></div>
              <div class="cmp-kpi"><span>Itens concluídos</span><strong>${totais.comprados} de ${totalItens}</strong></div>
            </div>
            <div class="cmp-progress"><div class="cmp-progress-bar" style="width:${Math.min(100, pct).toFixed(1)}%"></div><span>${pct.toFixed(0)}% do previsto já foi comprado</span></div>
            <p class="cmp-nota">Previsto = soma dos itens desta lista de compras (material + serviço de compra). O Orçamento (R$) usa composições com mão de obra embutida, então os dois totais não são iguais por construção — use esta lista para comprar e o Orçamento para a obra.</p>
          </div>
          <div class="cmp-toolbar" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin:14px 0 12px;">
            <input
              id="cmpSearchInput"
              class="cmp-search-input"
              type="search"
              placeholder="Buscar item, especificação ou observação..."
              value="${esc(activeSearch)}"
              style="flex:1 1 240px;min-width:180px;padding:6px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text);"
            />
            <div class="cmp-filter-group" role="group" aria-label="Filtrar compras por status" style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="mini-btn cmp-filter-btn ${activeFilter === 'todos' ? 'accent active' : ''}" data-filter="todos">Todos (${totalItens})</button>
              <button type="button" class="mini-btn cmp-filter-btn ${activeFilter === 'pendente' ? 'accent active' : ''}" data-filter="pendente">Pendentes (${totais.pendentes})</button>
              <button type="button" class="mini-btn cmp-filter-btn ${activeFilter === 'comprado' ? 'accent active' : ''}" data-filter="comprado">Comprados (${totais.comprados})</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="cmp-table">
              <thead><tr><th>Tópico</th><th>Progresso</th><th>Previsto</th><th>Pago</th><th>A comprar</th></tr></thead>
              <tbody>${resumoRows}</tbody>
            </table>
          </div>
        </div>
        ${categorias.map(blocoCategoria).join('')}
        <div id="cmpFilterEmpty" class="card span-2" style="display:none;text-align:center;padding:24px;">
          <p class="cmp-nota" style="margin:0;">Nenhum item corresponde à busca ou ao filtro selecionado.</p>
        </div>
      </div>`;

    const applyFilters = () => {
      const q = normalizeSearchText(uiFilterState.searchTerm).trim();
      const st = uiFilterState.filterStatus;
      let visibleCards = 0;

      host.querySelectorAll('.cmp-card').forEach((card) => {
        let visibleRows = 0;
        card.querySelectorAll('tbody tr[data-item]').forEach((tr) => {
          const rowStatus = tr.getAttribute('data-status') || 'pendente';
          const rowSearch = tr.getAttribute('data-search') || '';
          const matchStatus =
            st === 'todos' ||
            (st === 'comprado' && rowStatus === 'comprado') ||
            (st === 'pendente' && rowStatus !== 'comprado');
          const matchSearch = !q || rowSearch.indexOf(q) >= 0;
          const show = matchStatus && matchSearch;
          tr.style.display = show ? '' : 'none';
          if (show) visibleRows += 1;
        });
        card.style.display = visibleRows > 0 ? '' : 'none';
        if (visibleRows > 0) visibleCards += 1;
      });

      const emptyNotice = host.querySelector('#cmpFilterEmpty');
      if (emptyNotice) {
        emptyNotice.style.display = visibleCards === 0 ? '' : 'none';
      }
    };

    // ---- eventos ----
    const searchInp = host.querySelector('#cmpSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        uiFilterState.searchTerm = searchInp.value;
        applyFilters();
        if (typeof cbs.onFilterChange === 'function') {
          cbs.onFilterChange({ searchTerm: uiFilterState.searchTerm, filterStatus: uiFilterState.filterStatus });
        }
      });
    }
    host.querySelectorAll('.cmp-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiFilterState.filterStatus = normalizeFilterStatus(btn.getAttribute('data-filter'));
        host.querySelectorAll('.cmp-filter-btn').forEach((b) => {
          const isAct = b.getAttribute('data-filter') === uiFilterState.filterStatus;
          b.classList.toggle('accent', isAct);
          b.classList.toggle('active', isAct);
        });
        applyFilters();
        if (typeof cbs.onFilterChange === 'function') {
          cbs.onFilterChange({ searchTerm: uiFilterState.searchTerm, filterStatus: uiFilterState.filterStatus });
        }
      });
    });

    host.querySelectorAll('.cmp-check').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.getAttribute('data-id');
        if (typeof cbs.onStatus === 'function') {
          cbs.onStatus(id, cb.checked ? 'comprado' : 'pendente', cb.checked ? new Date().toISOString().slice(0, 10) : '');
        }
      });
    });
    host.querySelectorAll('.cmp-status').forEach((sel) => {
      sel.addEventListener('change', () => {
        if (typeof cbs.onStatus === 'function') {
          cbs.onStatus(sel.getAttribute('data-id'), sel.value, new Date().toISOString().slice(0, 10));
        }
      });
    });
    host.querySelectorAll('.cmp-qtd, .cmp-preco, .cmp-pago').forEach((inp) => {
      inp.addEventListener('change', () => {
        if (typeof cbs.onField !== 'function') return;
        const id = inp.getAttribute('data-id');
        const v = parseNumBR(inp.value);
        if (inp.classList.contains('cmp-qtd')) cbs.onField(id, { qtd: v });
        else if (inp.classList.contains('cmp-preco')) cbs.onField(id, { preco: v });
        else cbs.onField(id, { pago: v });
      });
    });
    host.querySelectorAll('.cmp-fornecedor').forEach((inp) => {
      inp.addEventListener('change', () => {
        if (typeof cbs.onField === 'function') {
          cbs.onField(inp.getAttribute('data-id'), {
            fornecedor: inp.value.trim(),
            consultedAt: inp.value.trim() ? new Date().toISOString().slice(0, 10) : '',
          });
        }
      });
    });
    host.querySelectorAll('.cmp-link').forEach((inp) => {
      inp.addEventListener('change', () => {
        if (typeof cbs.onField === 'function') {
          const val = inp.value.trim();
          const safe = !val || /^https?:\/\//i.test(val) ? val : '';
          cbs.onField(inp.getAttribute('data-id'), {
            link: safe,
            consultedAt: safe ? new Date().toISOString().slice(0, 10) : '',
          });
        }
      });
    });
    host.querySelectorAll('.cmp-obs').forEach((inp) => {
      inp.addEventListener('change', () => {
        if (typeof cbs.onField === 'function') {
          cbs.onField(inp.getAttribute('data-id'), { nota: inp.value });
        }
      });
    });
    const btnCsv = host.querySelector('#cmpExportCsv');
    if (btnCsv && typeof cbs.onExportCsv === 'function') btnCsv.addEventListener('click', cbs.onExportCsv);
    const btnJson = host.querySelector('#cmpExportJson');
    if (btnJson && typeof cbs.onExportJson === 'function') btnJson.addEventListener('click', cbs.onExportJson);
    const btnImp = host.querySelector('#cmpImportJson');
    if (btnImp && typeof cbs.onImportJson === 'function') btnImp.addEventListener('click', cbs.onImportJson);
    const btnReset = host.querySelector('#cmpReset');
    if (btnReset && typeof cbs.onReset === 'function') btnReset.addEventListener('click', cbs.onReset);

    applyFilters();
  }

  function comprasToCsv(categorias) {
    const list = Array.isArray(categorias) ? categorias : [];
    const linhas = ['TOPICO;ITEM;ESPECIFICACAO_MARCA;UNIDADE;QUANTIDADE;PRECO_UNITARIO;CUSTO;STATUS;VALOR_PAGO;OBS'];
    for (const c of list) {
      for (const it of c.itens) {
        linhas.push([
          '"' + c.cat.nome.replace(/"/g, '""') + '"',
          '"' + it.nome.replace(/"/g, '""') + '"',
          '"' + String(it.spec || '').replace(/"/g, '""') + '"',
          it.un,
          fmtNum(it.qty),
          it.preco.toFixed(2).replace('.', ','),
          it.custo.toFixed(2).replace('.', ','),
          it.status,
          (it.pago === null || it.pago === undefined ? '' : Number(it.pago).toFixed(2).replace('.', ',')),
          '"' + String(it.obsSalvo || '').replace(/"/g, '""') + '"',
        ].join(';'));
      }
    }
    const total = list.reduce((a, c) => a + c.previsto, 0);
    const gasto = list.reduce((a, c) => a + c.gasto, 0);
    linhas.push(['TOTAL', '""', '""', '', '', '', total.toFixed(2).replace('.', ','), '', gasto.toFixed(2).replace('.', ','), '""'].join(';'));
    return linhas.join('\n');
  }

  const api = {
    CATEGORIAS,
    CATEGORIAS_PROJETO,
    catalogoBase,
    buildProjectComprasCatalog,
    resumoPorCategoria,
    renderComprasView,
    comprasToCsv,
    ComprasDB,
    fmtBRL,
    parseNumBR,
    fmtNumBR,
    esc,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CasaCompras = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
