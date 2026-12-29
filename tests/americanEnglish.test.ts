import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const EXPLICIT = new Set([
  "aeroplane", "aeroplanes", "ageing", "aluminium", "amphitheatre", "anaemia", "anaemic", "anaesthesia",
  "anaesthetic", "anaesthetics", "analyse", "analysed", "analyser", "analysers", "analysing", "annualised",
  "apologise", "artefact", "artefacts", "caesium", "calibre", "calibres", "cancelled",
  "cancelling", "catalogue", "catalogued", "catalogues", "cataloguing", "catalyse", "catalysed", "catalysing",
  "centimetre", "centimetres", "centre", "centred", "centrepiece", "centrepieces", "centres", "centring",
  "channelled", "channelling", "cheque", "chequebook", "cheques", "cosier", "cosiest", "cosy",
  "counselled", "counselling", "counsellor", "counsellors", "defence", "defences", "dialled", "dialling",
  "diarrhoea", "distil", "draught", "encyclopaedia", "encyclopaedias", "enrol", "enrolment", "enrolments",
  "enrols", "epicentre", "epicentres", "equalled", "equalling", "favour", "favourability", "favours", "fibre",
  "fibres", "fictionalised", "foetal", "foetus", "foetuses", "fuelled", "fuelling", "fulfil", "fulfilment",
  "fulfilments", "fulfils", "grey", "greyed", "greying", "greyish", "greys", "gynaecologist", "haemorrhage",
  "haemorrhages", "haemorrhaging", "honour", "instalment", "instalments", "instil", "instils", "jeweller",
  "jewellery", "judgement", "judgemental", "judgements", "kerb", "kerbs", "kilometre", "kilometres", "labelled",
  "labelling", "labour", "leukaemia", "levelled", "levelling", "libelled", "licence", "licences", "liquorice",
  "litre", "litres", "lustre", "manoeuvrability", "manoeuvre", "manoeuvred", "manoeuvres", "manoeuvring",
  "marvelled", "marvellous", "meagre", "metre", "metres", "millilitre", "millilitres", "millimetre",
  "millimetres", "modelled", "modelling", "mould", "moulded", "moulding", "moulds", "mouldy", "moustache",
  "moustaches", "neighbour", "oedema", "oesophagus", "oestrogen", "offence", "offences", "omelette",
  "omelettes", "orthopaedic", "orthopaedics", "paediatric", "paediatrician", "paediatricians", "paediatrics",
  "paralyse", "paralysed", "paralyses", "paralysing", "pencilled", "plough", "ploughed", "ploughing", "ploughs",
  "practise", "practised", "practises", "practising", "pretence", "pretences", "professionalise", "programme",
  "programmes", "pyjama", "pyjamas", "quarrelled", "quarrelling", "randomise", "refuelled", "refuelling",
  "rivalled", "rivalling", "sabre", "sabres", "sceptic", "sceptical", "sceptically", "scepticism", "sceptics",
  "shovelling", "signalled", "signalling", "skilful", "skilfully", "smoulder", "smouldered", "smouldering",
  "sombre", "specialities", "speciality", "spectre", "spectres", "sulphate", "sulphur", "theatre", "theatres",
  "totalled", "totalling", "tranquillity", "travelled", "traveller", "travellers", "travelling", "tunnelled",
  "tunnelling", "tyre", "tyres", "unauthorised", "wilful", "wilfully", "yoghurt", "yoghurts",
]);
const OUR = 'ardour|armour|behaviour|candour|clamour|colour|endeavour|favour|fervour|flavour|harbour|honour|humour|labour|neighbour|odour|parlour|rancour|rumour|saviour|savour|splendour|tumour|valour|vapour|vigour';
const ISE = 'agon|amort|annual|antagon|apolog|author|bapt|brutal|burglar|canon|capital|caramel|categor|central|character|civil|colon|commercial|compartmental|computer|criminal|critic|custom|decriminal|democrat|demon|deput|destabil|digit|dramat|energ|equal|eulog|familiar|fantas|federal|fertil|fictional|final|formal|fratern|galvan|general|global|harmon|homogen|hospital|human|ideal|immun|incentiv|industrial|international|italic|item|jeopard|legal|legitim|liberal|local|magnet|marginal|material|maxim|memor|mesmer|metabol|militar|minim|mobil|modern|monet|monopol|moral|motor|national|natural|neutral|normal|optim|organ|oxid|pasteur|patron|penal|personal|philosoph|plagiar|polar|politic|popular|pressur|priorit|privat|professional|proselyt|public|pulver|radical|random|rational|real|recogn|regular|reorgan|revital|revolution|sanit|satir|scandal|scrutin|secular|sensit|serial|social|solemn|special|stabil|standard|steril|stigmat|strateg|subsid|summar|symbol|sympath|synchron|tantal|terror|theor|tranquill|trivial|union|unit|urban|util|vandal|vapor|visual|weapon|western|winter';
const BRITISH = new RegExp(
  '^(?:(?:dis|un|mis|re|pre|anti|pro|co)?(?:' + OUR + ')(?:s|ed|ing|ite|ites|itism|able|ably|ability|abilities|ful|less|hood|hoods|ly|er|ers|al|ally|ous|ously|ise|ised|ising)?)$' +
  '|^(?:(?:un|re|de|dis|non|over|mis)?(?:' + ISE + ')(?:ise|ised|ises|ising|isation|isations|iser|isers|isable))$',
  'i',
);

function britishWords(text: string): string[] {
  return (text.match(/[A-Za-z]+/g) ?? []).filter((w) => EXPLICIT.has(w.toLowerCase()) || BRITISH.test(w));
}

const INTERNAL_TOKENS = new Set(['defence', 'labour', 'grey', 'cancelled', 'randomise']);
const INTERNAL_PROPERTIES = new Set(['id', 'key', 'saveKey', 'storageKey', 'testID', 'testId', 'nativeID', 'tone', 'next', 'scenarioId', 'chainRootId']);

interface Finding { file: string; line: number; word: string; text: string }

function scanText(file: string, line: number, text: string, findings: Finding[]): void {
  if (INTERNAL_TOKENS.has(text)) return;
  if (/^(?:https?:\/\/|presidentsim:\/\/)\S+$/.test(text)) return;
  if (/^[A-Za-z0-9]+(?:[_.:/][A-Za-z0-9]+)+$/.test(text)) return;
  // Stored event data uses: id|category|source|offices|title|body|options.
  const decoded = file.endsWith('.txt.ts')
    ? text.split('\n').map((row) => {
        const parts = row.split('|');
        return parts.length >= 6 ? parts.slice(4).join('|') : row;
      }).join('\n')
    : text;
  // References within delimited content, such as hyphenated next-event ids, stay unchanged.
  const visible = decoded.replace(/\{\{[^}]*\}\}/g, ' ').replace(/https?:\/\/\S+/g, ' ');
  for (const segment of visible.split(/[|~]/)) {
    const trimmed = segment.trim();
    if (trimmed !== text.trim() && /^[a-z0-9]+(?:[-_.][a-z0-9]+)+$/.test(trimmed)) continue;
    for (const word of britishWords(segment)) {
      findings.push({ file, line, word, text: trimmed.slice(0, 160) });
    }
  }
}

function scanSource(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  if (file.endsWith('.json')) {
    const walk = (value: unknown, key = ''): void => {
      if (typeof value === 'string') {
        if (!INTERNAL_PROPERTIES.has(key)) {
          const offset = source.indexOf(JSON.stringify(value));
          scanText(file, offset < 0 ? 1 : source.slice(0, offset).split('\n').length, value, findings);
        }
      } else if (Array.isArray(value)) {
        value.forEach((v) => walk(v));
      } else if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) {
          if (k === 'de' || k === 'ja' || k === 'ko') continue;
          walk(v, k);
        }
      }
    };
    walk(JSON.parse(source));
    return findings;
  }

  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const nameOf = (n: ts.Node): string => n.getText(sf).replace(/^['"]|['"]$/g, '');
  const visit = (n: ts.Node): void => {
    if (ts.isPropertyAssignment(n) && ['de', 'ja', 'ko'].includes(nameOf(n.name))) return;
    // This existing validator lists the British spellings it rejects.
    if (ts.isVariableDeclaration(n) && nameOf(n.name) === 'BANNED_RE') return;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) ||
        ts.isTemplateMiddle(n) || ts.isTemplateTail(n) || ts.isJsxText(n)) {
      const p = n.parent;
      const internal =
        ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) ||
        ((ts.isPropertyAssignment(p) || ts.isPropertySignature(p)) && (p.name === n || INTERNAL_PROPERTIES.has(nameOf(p.name)))) ||
        (ts.isJsxAttribute(p) && INTERNAL_PROPERTIES.has(nameOf(p.name))) ||
        (ts.isElementAccessExpression(p) && p.argumentExpression === n) ||
        (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
          ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(p.operatorToken.kind)) ||
        ts.isCaseClause(p) ||
        (ts.isCallExpression(p) && (p.expression.kind === ts.SyntaxKind.ImportKeyword || p.expression.getText(sf) === 'require'));
      if (!internal) {
        scanText(file, sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, n.text, findings);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return findings;
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!['de', 'ja', 'ko'].includes(entry.name)) out.push(...listFiles(join(dir, entry.name)));
    } else if (/\.(ts|tsx|json)$/.test(entry.name) && !/-(de|ja|ko)\.json$/.test(entry.name)) {
      out.push(join(dir, entry.name));
    }
  }
  return out;
}

describe('President Sim American English', () => {
  it('detects common British spellings in user-facing text', () => {
    const samples = [
      'Favourability poll', 'Colour', 'Honour', 'Behaviour', 'Centre', 'Organise',
      'Realise', 'Analyse', 'Defence budget', 'Offence', 'Programme', 'Labour Party',
      'A licence', 'Travelled', 'Cancelled', 'Unauthorised biography',
    ];
    for (const sample of samples) {
      expect(scanSource('sample.ts', 'const text = ' + JSON.stringify(sample) + ';').length, sample).toBeGreaterThan(0);
    }
    expect(scanSource('sample.json', JSON.stringify({ title: 'Favourability poll' }))).toHaveLength(1);
    expect(scanSource('sample.tsx', '<Text>Pick a colour</Text>')).toHaveLength(1);
    const american = 'Favorability poll: color, honor, behavior, center, organize, realize, analyze, defense, program, labor, license. Advertise, advise, exercise, surprise, compromise and analysis.';
    expect(scanSource('sample.ts', 'const text = ' + JSON.stringify(american) + ';')).toEqual([]);
  });

  it('ignores code identifiers, ids, save keys, comments and other languages', () => {
    const source = [
      "// Colour in a comment",
      "const defenceBudget = { id: 'ib-dip-canada-defence', saveKey: 'colour', defence: 'defence' };",
      "const translations = { de: { title: 'Programme' } };",
      "const same = defenceBudget.defence === 'defence';",
    ].join('\n');
    expect(scanSource('sample.ts', source)).toEqual([]);
    expect(scanSource('events.txt.ts', "export const E = 'q3-g-callcentre|inbox|Economy|G|Call-center closures|Calls are down.|Act~Done.~approval+1';")).toEqual([]);
  });

  it('uses American spelling throughout English content and UI', () => {
    const files = ['App.tsx', 'index.ts', 'app.json', 'locales/en.json', ...listFiles('src'), ...listFiles('modules')];
    expect(files.length).toBeGreaterThan(100);
    const findings = files.flatMap((file) => scanSource(file, readFileSync(file, 'utf8')));
    expect(findings).toEqual([]);
  });
});
