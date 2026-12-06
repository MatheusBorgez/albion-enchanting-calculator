import { useMemo, useState, type FormEvent } from "react";
import {
  CITIES,
  REGIONS,
  cityById,
  formatPercent,
  formatSilver,
  listOutputItems,
  type CityId,
  type RegionId,
} from "@albion/core";
import {
  fetchCrafts,
  fetchPrices,
  initialApiBase,
  rememberApiBase,
  type CraftResponse,
  type PriceResponse,
} from "./api";

const outputs = listOutputItems();

export function App() {
  const [tab, setTab] = useState<"crafts" | "prices">("crafts");
  const [apiBase, setApiBase] = useState(initialApiBase);
  const [region, setRegion] = useState<RegionId>("west");
  const [city, setCity] = useState<CityId>("brecilien");
  const [premium, setPremium] = useState(true);
  const [focus, setFocus] = useState(false);
  const [dailyBonus, setDailyBonus] = useState(0);
  const [stationFee, setStationFee] = useState(500);
  const [kind, setKind] = useState<"all" | "craft" | "enchant">("all");
  const [crafts, setCrafts] = useState<CraftResponse | null>(null);
  const [itemId, setItemId] = useState(outputs[0]?.itemId ?? "T4_BAG");
  const [prices, setPrices] = useState<PriceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const itemLabel = useMemo(() => {
    const map = new Map(outputs.map((item) => [item.itemId, item]));
    return (id: string) => {
      const item = map.get(id);
      if (!item) {
        return id;
      }
      return `${item.name.pt} ${item.tier}.${item.enchantment}`;
    };
  }, []);

  async function onCrafts(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    rememberApiBase(apiBase);
    try {
      setCrafts(
        await fetchCrafts(apiBase, {
          region,
          city,
          premium,
          focus,
          dailyBonus,
          stationFee,
          kind,
        }),
      );
    } catch (cause) {
      setCrafts(null);
      setError(cause instanceof Error ? cause.message : "Falha ao consultar.");
    } finally {
      setLoading(false);
    }
  }

  async function onPrices(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    rememberApiBase(apiBase);
    try {
      setPrices(await fetchPrices(apiBase, region, itemId));
    } catch (cause) {
      setPrices(null);
      setError(cause instanceof Error ? cause.message : "Falha ao consultar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="wrap">
      <header>
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" width={40} height={40} />
          <h1>Lucro de crafting no Albion</h1>
        </div>
        <p>
          Compara o que sobra ao vender o item com o custo dos materiais, o imposto do mercado e a
          taxa da estação. Os preços vêm do Albion Online Data Project. Não é um projeto da Sandbox
          Interactive.
        </p>
      </header>

      <label className="span-2">
        URL da API
        <input
          value={apiBase}
          placeholder="vazio usa /api neste host"
          onChange={(event) => setApiBase(event.target.value.trim())}
        />
      </label>

      <div className="tabs" role="tablist">
        <button type="button" className="ghost" aria-selected={tab === "crafts"} onClick={() => setTab("crafts")}>
          Crafts
        </button>
        <button type="button" className="ghost" aria-selected={tab === "prices"} onClick={() => setTab("prices")}>
          Onde vender
        </button>
      </div>

      {tab === "crafts" ? (
        <form className="filters" onSubmit={onCrafts}>
          <label>
            Servidor
            <select value={region} onChange={(event) => setRegion(event.target.value as RegionId)}>
              {REGIONS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cidade do craft
            <select value={city} onChange={(event) => setCity(event.target.value as CityId)}>
              {CITIES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Premium
            <select value={String(premium)} onChange={(event) => setPremium(event.target.value === "true")}>
              <option value="true">Com Premium (imposto 4%)</option>
              <option value="false">Sem Premium (imposto 8%)</option>
            </select>
          </label>
          <label>
            Foco
            <select value={String(focus)} onChange={(event) => setFocus(event.target.value === "true")}>
              <option value="false">Sem foco</option>
              <option value="true">Com foco (+59)</option>
            </select>
          </label>
          <label>
            Bônus diário
            <select value={dailyBonus} onChange={(event) => setDailyBonus(Number(event.target.value))}>
              <option value={0}>Nenhum</option>
              <option value={10}>+10</option>
              <option value={20}>+20</option>
            </select>
          </label>
          <label>
            Tipo
            <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
              <option value="all">Craft e encanto</option>
              <option value="craft">Só craft</option>
              <option value="enchant">Só encanto</option>
            </select>
          </label>
          <label>
            Taxa da estação / 100 nutrição
            <input
              type="number"
              min={0}
              max={100000}
              value={stationFee}
              onChange={(event) => setStationFee(Number(event.target.value))}
            />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Consultando…" : "Calcular"}
          </button>
        </form>
      ) : (
        <form className="filters" onSubmit={onPrices}>
          <label>
            Servidor
            <select value={region} onChange={(event) => setRegion(event.target.value as RegionId)}>
              {REGIONS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label className="span-2">
            Item
            <select value={itemId} onChange={(event) => setItemId(event.target.value)}>
              {outputs.map((item) => (
                <option key={item.itemId} value={item.itemId}>
                  {item.name.pt} {item.tier}.{item.enchantment}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Consultando…" : "Ver preços"}
          </button>
        </form>
      )}

      {error ? <p className="error">{error}</p> : null}

      {tab === "crafts" && crafts ? (
        <section>
          <p className="note">
            {crafts.count} resultados. {crafts.skipped} ficaram de fora por falta de preço. A venda
            assume o menor sell order da cidade mais cara. O volume é o último dia publicado nessa
            cidade.
            {crafts.volumeWarning ? ` Volume: ${crafts.volumeWarning}` : ""}
          </p>
          {crafts.results.length === 0 ? (
            <p>Nenhum craft com preço suficiente nos dados atuais.</p>
          ) : (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Tipo</th>
                    <th className="num">Lucro</th>
                    <th className="num">Margem</th>
                    <th className="num">Venda/dia</th>
                    <th>Vender em</th>
                    <th className="num">Custo</th>
                    <th className="num">RRR</th>
                  </tr>
                </thead>
                <tbody>
                  {crafts.results.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div>
                          {row.name.pt} {row.tier}.{row.enchantment}
                        </div>
                        <details>
                          <summary>Materiais</summary>
                          <ul>
                            {row.materials.map((material) => (
                              <li key={material.itemId}>
                                {material.count} × {material.name.pt} em{" "}
                                {cityById(material.city)?.label} a {formatSilver(material.unitPrice)}
                                {material.returnable
                                  ? ` (efetivo ${material.effectiveCount.toFixed(2)})`
                                  : " (não volta)"}
                              </li>
                            ))}
                          </ul>
                        </details>
                      </td>
                      <td>{row.kind === "craft" ? "Craft" : `Encanto .${row.fromEnchantment} → .${row.enchantment}`}</td>
                      <td className={row.profit >= 0 ? "num good" : "num bad"}>{formatSilver(row.profit)}</td>
                      <td className="num">{row.margin === null ? "—" : formatPercent(row.margin)}</td>
                      <td className="num">{row.dailyVolume === null ? "—" : formatSilver(row.dailyVolume)}</td>
                      <td>{cityById(row.sellCity)?.label}</td>
                      <td className="num">{formatSilver(row.totalCost)}</td>
                      <td className="num">{formatPercent(row.resourceReturnRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {tab === "prices" && prices
        ? prices.items.map((item) => (
            <section key={item.itemId}>
              <p className="note">
                {itemLabel(item.itemId)}
                {item.bestSellCity
                  ? ` — maior sell order em ${cityById(item.bestSellCity)?.label}: ${formatSilver(item.bestSellPrice ?? 0)}.`
                  : " — sem sell order publicado."}
              </p>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Cidade</th>
                      <th className="num">Menor venda</th>
                      <th>Visto em</th>
                      <th className="num">Maior compra</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.cities.map((row) => (
                      <tr key={row.city} className={row.city === item.bestSellCity ? "best" : undefined}>
                        <td>{row.label}</td>
                        <td className="num">{row.sellPriceMin > 0 ? formatSilver(row.sellPriceMin) : "—"}</td>
                        <td>{row.sellPriceMinDate ? row.sellPriceMinDate.replace("T", " ") : "—"}</td>
                        <td className="num">{row.buyPriceMax > 0 ? formatSilver(row.buyPriceMax) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))
        : null}

      <footer>
        <p>
          Imposto 4% com Premium e 8% sem, mais 2,5% para criar a sell order. O retorno de recursos
          é bônus / (100 + bônus). A taxa da estação é item value × 0,1125 × taxa / 100. Fontes e a
          fórmula completa estão no README.
        </p>
      </footer>
    </div>
  );
}
