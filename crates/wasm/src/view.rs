//! Conversão do estado da simulação para o cliente. Floats aparecem só aqui, na saída.

use roeSim::campaign::MAX_ATTACK;
use roeSim::exchange::LOT;
use roeSim::globe;
use roeSim::{
    AiDifficulty, BuildingId, CampaignState, Climate, Command, FogState, Fx, GameData, MapGrid, MapKind, MapSize, MarketTrade, Placement, PlayerId,
    ResourceKind, SimWorld, SiteId, SiteKind, TerrainType, Vec2Fx, Unit, UnitOrder,
};
use roeSim::sites::{POST_TICKS, TOWN_TICKS};
use serde_json::{Value, json};

fn f(v: Fx) -> f64 {
    v.to_num::<f64>()
}

pub fn gameData(data: &GameData) -> Value {
    let ai = [AiDifficulty::Passive, AiDifficulty::Easy, AiDifficulty::Normal, AiDifficulty::Hard];
    json!({
        "units": data.units,
        "buildings": data.buildings,
        "ages": data.ages,
        "techs": data.techs,
        "nations": data.nations,
        "wonders": data.wonders,
        "leaders": data.leaders,
        "sites": data.sites,
        "campaignGoals": data.world.goals,
        "sectorNames": data.world.sectors.iter().map(|s| (s.id.clone(), json!(s.name))).collect::<serde_json::Map<_, _>>(),
        "difficulties": ai.map(|d| json!({ "id": d, "label": d.label() })),
        "maps": MapKind::PRESETS.iter().chain(&MapKind::RANDOM).map(|m| json!({
            "id": m, "label": m.label(), "summary": m.summary(), "preset": m.isPreset(), "climate": m.climate(),
        })).collect::<Vec<_>>(),
        "mapSizes": MapSize::ALL.map(|s| json!({ "id": s, "label": s.label(), "tiles": s.tiles(), "maxOpponents": s.maxOpponents() })),
    })
}

fn orderLabel(order: &UnitOrder) -> &'static str {
    match order {
        UnitOrder::Idle => "Parado",
        UnitOrder::Move { .. } => "Em marcha",
        UnitOrder::AttackUnit(_) => "Atacando unidade",
        UnitOrder::AttackBuilding(_) => "Atacando construção",
        UnitOrder::Gather { .. } => "Coletando",
        UnitOrder::Build(_) => "Construindo",
        UnitOrder::Repair(_) => "Reformando",
        UnitOrder::Trade => "Em rota de comércio",
        UnitOrder::Settle(_) => "A caminho do destino",
    }
}

/// O que um Mercador faz no recurso ou na cidade independente aonde foi mandado.
fn settling(w: &SimWorld, u: &Unit, id: SiteId) -> &'static str {
    match w.site(id) {
        Some(s) if s.kind == SiteKind::City && w.isGuarded(s) => "Espera as tropas vencerem a guarda",
        Some(s) if s.claimant == Some(u.owner) && s.kind == SiteKind::City => "Assentando-se na cidade",
        Some(s) if s.claimant == Some(u.owner) => "Erguendo o entreposto",
        _ => orderLabel(&u.order),
    }
}

/// O que o trabalhador leva nas costas até a madeireira ou a mina.
fn cargo(u: &Unit) -> Option<&'static str> {
    match u.order {
        UnitOrder::Gather { resource, .. } if u.returningToDropoff => {
            Some(if resource == ResourceKind::Metal { "ore" } else { "log" })
        }
        _ => None,
    }
}

/// Id do ícone que representa uma tarefa na fila de uma unidade.
fn taskIcon(w: &SimWorld, task: &Command) -> String {
    let id = match task {
        Command::RepairBuilding { target, .. } => w.building(*target).map_or("build", |b| b.kind.as_str()),
        Command::GatherAt { tile, .. } => match w.buildingAtTile(tile.0, tile.1) {
            Some(b) => b.kind.as_str(),
            None if w.map.tile(tile.0, tile.1) == Some(TerrainType::Forest) => "wood",
            None => "metal",
        },
        Command::AttackUnit { .. } | Command::AttackBuilding { .. } => "attack",
        Command::Settle { site, .. } => w.site(*site).map_or("move", |s| if s.kind == SiteKind::City { "free_city" } else { s.def.as_str() }),
        _ => "move",
    };
    id.into()
}

/// Pontos clicados por onde a unidade ainda vai passar, se ela tiver um caminho enfileirado.
fn waypoints(u: &Unit) -> Vec<[f64; 2]> {
    let current = u.waypoint.filter(|_| {
        matches!(u.order, UnitOrder::Move { .. }) && (u.waypointQueued || !u.tasks.is_empty())
    });
    let queued = u.tasks.iter().filter_map(|t| match t {
        Command::MoveUnits { target, .. } => Some(*target),
        _ => None,
    });
    current.into_iter().chain(queued).map(|p| [f(p.x), f(p.y)]).collect()
}

/// Rota de uma carruagem de comércio.
fn route(w: &SimWorld, u: &Unit) -> Value {
    u.route.as_ref().map_or(Value::Null, |r| json!({
        "home": r.home, "target": r.target, "returning": r.returning,
        "trading": u.order == UnitOrder::Trade, "active": w.isTrading(u), "needsDock": w.awaitsDock(u), "overseas": w.marketsOverseas(u),
    }))
}

pub fn snapshot(w: &SimWorld) -> Value {
    json!({
        "tick": w.tick,
        "width": w.map.width,
        "height": w.map.height,
        "seed": w.map.seed,
        "climate": w.map.climate,
        "plan": w.map.plan,
        "winner": w.winner,
        "territoryVersion": w.territory.version,
        "roadVersion": w.roadVersion,
        "players": w.players.iter().map(|p| json!({
            "id": p.id,
            "nation": p.nationId,
            // Nome da civilização provisória, se for uma.
            "people": p.people.as_ref().and_then(|sector| w.data.people(sector)).map(|people| &people.name),
            "age": p.age,
            "resources": p.resources,
            "rates": p.gatherRates,
            "commerceCap": p.commerceCap,
            "caps": p.resourceCaps,
            "libraryTechs": p.libraryTechs(&w.data),
            "techs": p.researchedTechs,
            "tax": p.taxPct(&w.data),
            "taxMax": p.taxPowers(&w.data).0,
            "taxYield": p.taxPowers(&w.data).1,
            "wonders": p.wondersBuilt,
            "fogVersion": p.fogVersion,
            "ai": p.aiDifficulty.map(AiDifficulty::label),
            "defeatedBy": p.defeatedBy,
            "decadence": p.decadence.as_ref().map(|d| json!({
                "capital": d.capital, "invader": d.invader, "left": d.remaining, "total": d.total,
                "choices": d.choices.iter().map(|(city, side)| json!({ "city": city, "side": side })).collect::<Vec<_>>(),
            })),
        })).collect::<Vec<_>>(),
        "units": w.units.iter().map(|u| json!({
            "id": u.id,
            "owner": u.owner,
            "kind": u.kind,
            "name": u.name,
            "class": u.class,
            "domain": u.domain,
            "x": f(u.pos.x), "y": f(u.pos.y),
            "px": f(u.prevPos.x), "py": f(u.prevPos.y),
            "fx": f(u.facing.x), "fy": f(u.facing.y),
            "hp": u.hp, "maxHp": u.maxHp, "attack": u.attack, "armor": u.armor,
            "lunging": u.attackCooldownMax > 0
                && u.attackCooldown > u.attackCooldownMax.saturating_sub(5),
            "cooldown": u.attackCooldown, "cooldownMax": u.attackCooldownMax,
            "afloat": w.isAfloat(u),
            "tier": u.eraTier,
            "order": if u.exploring { "Explorando" } else if u.isReturning() { "Voltando ao posto" } else if let UnitOrder::Settle(id) = u.order { settling(w, u, id) } else { orderLabel(&u.order) },
            "idle": u.order == UnitOrder::Idle && !u.exploring,
            "exploring": u.exploring,
            "stance": u.stance,
            // O gesto do último ataque que sofreu, enquanto é recente.
            "reaction": u.reaction.filter(|r| w.tick < r.tick + 20).map(|r| json!({ "kind": r.kind, "tick": r.tick })),
            "tasks": u.tasks.iter().map(|t| taskIcon(w, t)).collect::<Vec<_>>(),
            "waypoints": waypoints(u),
            "attrition": u.inEnemyTerritory && !u.supplied,
            "supplied": u.supplied,
            "commander": u.commander,
            "commanded": u.officer.is_some(),
            "work": u.workAnim,
            "carrying": cargo(u),
            "route": route(w, u),
        })).collect::<Vec<_>>(),
        "buildings": w.buildings.iter().map(|b| json!({
            "id": b.id,
            "owner": b.owner,
            "founder": b.founder.unwrap_or(b.owner),
            "kind": b.kind,
            "wonder": b.wonderId,
            "tile": b.tile,
            "footprint": b.footprint,
            "hp": b.hp, "maxHp": b.maxHp,
            "progress": b.buildProgress, "required": b.buildRequired,
            "complete": b.isComplete(),
            "disabled": b.disabled,
            "assimilation": b.assimilation,
            "slots": b.workerSlots,
            "efficiency": w.marketEfficiencyPct(b.id).unwrap_or_else(|| w.efficiencyPct(b.owner, &b.kind, b.centerTile())),
            "workers": if b.workerSlots > 0 { w.buildingAssignedWorkers(b.id) } else { 0 },
            "queue": b.trainQueue.iter().map(|t| json!({
                "kind": t.unitKind, "left": t.remainingTicks, "total": t.totalTicks,
            })).collect::<Vec<_>>(),
            "research": b.researchQueue.iter().map(|r| json!({
                "kind": r.id, "left": r.remainingTicks, "total": r.totalTicks,
            })).collect::<Vec<_>>(),
            "demolition": b.demolition.map(|d| json!({
                "kind": "demolish", "left": d.remainingTicks, "total": d.totalTicks,
            })),
            // No automático, a construção que o próximo cidadão vai ocupar.
            "rally": b.rallyPoint.or_else(|| w.autoRallyTarget(b).map(|t| t.centerPos())).map(|p| [f(p.x), f(p.y)]),
            "autoRally": b.autoRally,
            "city": b.cityId,
        })).collect::<Vec<_>>(),
        "sites": w.sites.iter().map(|s| json!({
            "id": s.id, "kind": s.kind, "def": s.def, "tile": s.tile, "holder": s.holder, "post": s.post,
            "claimant": s.claimant, "guarded": s.kind == SiteKind::City && w.isGuarded(s),
            "progress": f64::from(s.progress) / f64::from(if s.kind == SiteKind::City { TOWN_TICKS } else { POST_TICKS }),
            "houses": s.houses,
        })).collect::<Vec<_>>(),
        "cities": w.cities.iter().map(|c| json!({
            "id": c.id, "owner": c.owner, "name": c.name, "tile": c.centerTile,
            "building": c.buildingId, "capital": w.isCapital(c), "range": w.cityRange(c),
            "size": c.size, "kinds": w.cityKinds(c),
        })).collect::<Vec<_>>(),
        "combat": w.combatEvents.iter().map(|e| json!({
            "tick": e.tick,
            "owner": e.owner,
            "victim": e.victim,
            "from": [f(e.from.x), f(e.from.y)],
            "to": [f(e.to.x), f(e.to.y)],
            "ranged": e.isRanged,
            "siege": e.isSiege,
        })).collect::<Vec<_>>(),
    })
}

/// Rotas de um mercado. Os ganhos por minuto não incluem o bônus do império.
fn trade(t: &MarketTrade) -> Value {
    json!({
        "market": t.market, "city": t.city, "wagon": t.wagon, "owned": t.owned, "active": t.active,
        "efficiency": t.efficiency, "income": f64::from(t.income) / 100.0,
        "destinations": t.destinations.iter().map(|d| json!({
            "market": d.market, "city": d.city, "state": d.state, "current": d.current, "income": f64::from(d.income) / 100.0,
        })).collect::<Vec<_>>(),
    })
}

/// Vagas, suporte e limite de cada recurso. Os ganhos por minuto não incluem o bônus do império.
fn production(w: &SimWorld, player: PlayerId) -> Value {
    let perMin = |hundredths: i32| f64::from(hundredths) / 100.0;
    let all = w.productionSources(player);
    ResourceKind::ALL
        .iter()
        .filter_map(|&kind| Some((kind, w.production(player, kind, &all)?)))
        .map(|(kind, p)| (format!("{kind:?}").to_lowercase(), json!({
            "producers": w.producers(player, kind).iter().map(|s| json!({
                "building": s.building, "city": s.city, "slots": s.slots, "workers": s.workers,
            })).collect::<Vec<_>>(),
            "supports": p.supports.iter().map(|s| json!({
                "building": s.building, "city": s.city, "pct": s.pct, "cap": s.cap, "gain": perMin(s.gain),
            })).collect::<Vec<_>>(),
            "principals": p.principals.iter().map(|x| json!({
                "building": x.building, "pct": x.pct, "cap": x.cap,
            })).collect::<Vec<_>>(),
            "bonusPct": p.bonusPct,
            "passive": p.passive,
            "siteIncome": p.siteIncome,
            "sitePct": p.sitePct,
            "siteBeyondPct": p.siteBeyondPct,
            "trade": p.trade.iter().map(trade).collect::<Vec<_>>(),
            "cap": p.cap,
            "generalCap": p.generalCap,
            "extraCap": p.extraCap,
            "capTechPct": p.capTechPct,
            "beyond": p.beyond,
            "uncapped": p.uncapped,
            "total": p.total,
            "tax": p.tax,
            "taxIncome": p.taxIncome,
        })))
        .collect::<serde_json::Map<_, _>>()
        .into()
}

/// `library` é a construção selecionada: as permissões de pesquisa valem para a fila dela.
pub fn hud(w: &SimWorld, player: PlayerId, library: Option<BuildingId>) -> Value {
    json!({
        "ageCost": w.effectiveAgeCost(player),
        "production": production(w, player),
        // Só com um mercado em funcionamento selecionado.
        "trade": library.and_then(|b| w.marketTrade(b)).map(|t| trade(&t)),
        // Idem: o que um lote de cada recurso custa e rende agora.
        "exchange": library.filter(|&b| w.canExchangeAt(player, b)).map(|_| json!({
            "lot": LOT,
            "goods": w.quotes().map(|q| json!({ "resource": q.resource, "pct": q.pct, "buy": q.buy, "sell": q.sell })),
        })),
        "command": w.data.units.iter().filter_map(|u| {
            Some((u.id.clone(), json!(w.player(player)?.commandAura(&w.data, &u.id)?)))
        }).collect::<serde_json::Map<_, _>>(),
        "unitLimits": w.data.units.iter().filter_map(|u| {
            let limit = w.unitLimitFor(player, &u.id)?;
            Some((u.id.clone(), json!({ "owned": w.unitCountOfKind(player, &u.id), "limit": limit })))
        }).collect::<serde_json::Map<_, _>>(),
        // Só com uma construção principal desativada na seleção.
        "reactivation": library.and_then(|b| Some(json!({
            "cost": w.reactivationCost(b)?, "can": w.canReactivate(player, b),
        }))),
        "canAdvance": library.is_some_and(|b| w.canAdvanceAge(player, b)),
        "buildings": w.data.buildings.iter().map(|b| (b.id.clone(), json!({
            "owned": if b.isCityCenter { w.foundedCities(player) } else { w.buildingCountOfKind(player, &b.id) },
            "limit": w.buildingLimitFor(player, &b.id),
            // Cheias, as cidades não aceitam mais nenhuma, mesmo que a soma dos limites sobre.
            "full": w.empireQuota(player, &b.id).is_some_and(|(_, room)| !room) || b.isCityCenter && !w.hasCityRoom(player),
        }))).collect::<serde_json::Map<_, _>>(),
        "techs": w.data.techs.iter().map(|t| (t.id.clone(), json!({
            "can": library.is_some_and(|b| w.canResearchTech(player, b, &t.id)),
            "cost": w.effectiveTechCost(player, &t.id),
        }))).collect::<serde_json::Map<_, _>>(),
        "wonders": w.data.wonders.iter().map(|x| (x.id.clone(), json!({
            "claimed": w.isWonderClaimed(&x.id),
            "cost": w.effectiveBuildingCost(player, "wonder", Some(&x.id)),
        }))).collect::<serde_json::Map<_, _>>(),
    })
}

/// A cidade a que uma construção pertenceria em `center`, quantas do tipo ela tem e quantas sustenta.
pub fn quota(w: &SimWorld, player: PlayerId, kind: &str, center: (u32, u32)) -> Value {
    w.quotaAt(player, kind, center).map_or(Value::Null, |(city, q)| json!({ "city": city, "owned": q.owned, "limit": q.limit }))
}

/// `free`, `repeated` ou `blocked`; `by`, só em `repeated`, é a construção que já está lá.
pub fn placement(w: &SimWorld, player: PlayerId, kind: &str, tile: (u32, u32), wonder: Option<&str>) -> Value {
    let (state, by) = match w.placementAt(player, kind, tile, wonder) {
        Placement::Free => ("free", None),
        Placement::Repeated { by } => ("repeated", by),
        Placement::Blocked => ("blocked", None),
    };
    json!({ "state": state, "by": by })
}

/// O que a biblioteca de jogos salvos mostra de um save; os campos têm os nomes dos de `snapshot` e `campaign`.
pub fn summary(w: &SimWorld, c: Option<&CampaignState>) -> Value {
    json!({
        "tick": w.tick,
        "plan": w.map.plan,
        "players": w.players.iter().map(|p| json!({
            "id": p.id,
            "nation": p.nationId,
            "people": p.people.as_ref().and_then(|sector| w.data.people(sector)).map(|people| &people.name),
            "age": p.age,
        })).collect::<Vec<_>>(),
        "campaign": c.map(|c| json!({ "nation": c.playerNation, "turn": c.turn, "battle": c.battle, "fought": c.fought })),
    })
}

pub fn campaign(c: &CampaignState, data: &GameData) -> Value {
    let bonuses = c.bonuses(data, &c.playerNation);
    let world = &data.world;
    json!({
        "nation": c.playerNation,
        "ai": c.difficulty,
        "turn": c.turn,
        "owned": c.count(&c.playerNation),
        "goal": c.goal,
        "winner": c.winner,
        "lost": c.isLost(),
        // As peças do jogador: no mapa e na reserva, quantas o império sustenta e quantas chegam no próximo turno.
        "pieces": c.total(&c.playerNation),
        "limit": c.limit(&c.playerNation),
        "reserve": c.reserve(&c.playerNation),
        "recruits": c.nextRecruits(),
        "maxAttack": MAX_ATTACK,
        "battle": c.battle,
        "threat": c.threat.as_ref().map(|t| json!({
            "attacker": t.attacker, "sector": t.sector, "from": t.from, "pieces": t.pieces, "holds": 100 - c.odds(data, t),
        })),
        "events": c.events,
        // Os ataques do jogador no turno em andamento, que o jornal ainda não contou.
        "fought": c.fought,
        "bonuses": {
            "resources": bonuses.resources, "infantry": bonuses.infantry, "cavalry": bonuses.cavalry,
            "citizens": bonuses.citizens,
        },
        "sectors": world.sectors.iter().map(|s| json!({
            "id": s.id,
            "name": s.name,
            "owner": c.owner(&s.id),
            // Quem defende um setor sem dono.
            "people": s.people.as_ref().map(|p| &p.name),
            "leader": s.people.as_ref().map(|p| &p.leaders[0]),
            "home": s.home,
            // A civilização que esse povo provisório imita.
            "base": s.people.as_ref().and_then(|p| p.bases.iter().find(|b| **b != c.playerNation)),
            "pieces": c.have(&s.id),
            // Quantas ainda podem agir neste turno.
            "ready": if c.owner(&s.id) == Some(&c.playerNation) { c.ready(&s.id) } else { 0 },
            "invadable": c.canInvade(data, &s.id),
            // De onde o jogador pode atacá-lo.
            "origins": if c.canInvade(data, &s.id) { c.origins(data, &c.playerNation, &s.id) } else { Vec::new() },
            "bonus": s.bonus.label(),
            "map": s.terrain,
            "neighbors": world.sectors.iter().filter(|o| world.areNeighbors(&s.id, &o.id)).map(|o| &o.id).collect::<Vec<_>>(),
        })).collect::<Vec<_>>(),
    })
}

/// Número de cada terreno nas grades enviadas ao cliente (`TERRAIN` em `game.ts`).
fn terrainCode(tile: TerrainType) -> u8 {
    match tile {
        TerrainType::Water => 0,
        TerrainType::Sand => 1,
        TerrainType::Grass => 2,
        TerrainType::Forest => 3,
        TerrainType::Hill => 4,
        TerrainType::Mountain => 5,
        TerrainType::River => 6,
    }
}

/// Na ordem de `CLIMATE_CODE`, no cliente.
fn climateCode(climate: Climate) -> u8 {
    match climate {
        Climate::Temperate => 0,
        Climate::Desert => 1,
        Climate::Snow => 2,
        Climate::Tropical => 3,
    }
}

/// O clima de cada lugar, nos mapas em que ele muda de uma região para outra.
fn climates(map: &MapGrid) -> Option<Vec<u8>> {
    Some(globe::climates(map.plan.as_ref()?)?.into_iter().map(climateCode).collect())
}

/// Um dígito por tile, linha a linha, e o lugar das capitais.
pub fn mapPreview(map: &MapGrid, sites: &[(u32, u32)]) -> Value {
    json!({
        "width": map.width,
        "height": map.height,
        "tiles": map.tiles().iter().map(|&t| char::from(b'0' + terrainCode(t))).collect::<String>(),
        "capitals": sites,
        // Um dígito por quadrado da grade; nulo nos mapas de um clima só.
        "climates": climates(map).map(|grid| grid.into_iter().map(|code| char::from(b'0' + code)).collect::<String>()),
    })
}

fn pieces(list: &[Vec<Vec2Fx>]) -> Vec<Vec<[f64; 2]>> {
    list.iter().map(|piece| piece.iter().map(|p| [f(p.x), f(p.y)]).collect()).collect()
}

/// As ruas das cidades: por onde passam e os trechos à vista.
pub fn streets(w: &mut SimWorld) -> Value {
    w.currentStreets().iter().map(|s| json!({ "owner": s.owner, "tiles": s.tiles, "pieces": pieces(&s.pieces) })).collect()
}

/// Trechos abertos das estradas entre mercados.
pub fn roads(w: &SimWorld) -> Value {
    w.roadPieces().iter().map(|(owner, list)| json!({ "owner": owner, "pieces": pieces(list) })).collect()
}

pub fn grid(w: &SimWorld, kind: u32, player: PlayerId) -> Vec<u8> {
    match kind {
        0 => w.map.heights().iter().flat_map(|h| h.to_num::<f32>().to_le_bytes()).collect(),
        1 => w.map.tiles().iter().map(|&tile| terrainCode(tile)).collect(),
        4 => climates(&w.map).unwrap_or_default(),
        2 => w.territory.owners().iter().map(|owner| owner.map_or(255, |p| p.0)).collect(),
        _ => w.player(player).map_or(Vec::new(), |p| {
            p.fog
                .iter()
                .map(|state| match state {
                    FogState::Unexplored => 0,
                    FogState::Explored => 1,
                    FogState::Visible => 2,
                })
                .collect()
        }),
    }
}
