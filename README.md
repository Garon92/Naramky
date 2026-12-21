# Náramky

Plánovač korálkových náramků s náhledem, který vypadá jako fotka. Běží celý v prohlížeči.

**Web:** https://garon.cz/Naramky/

## Co to umí

- **Výběr barev:** klepneš na srdíčko nebo část náramku a vybereš barvu, pro všechny stejné kusy najednou, nebo pro každý zvlášť. Přidat se dají i přebarvené kusy, klepnutím na jednotlivé korálky. Barvy jsou skutečné korálky Miyuki Delica, v oblíbených je 97 lesklých i matných, seřazených od světlých po tmavé, a pak celý katalog s hledáním podle názvu nebo kódu. Barvy z návrhu a naposledy použité čekají nad nimi.
- **Skládačka motivů:** u šitých a tkaných pásů je nahoře řada dlaždic. Každý motiv jde vyměnit, přesunout, zdvojit nebo odebrat, mezi tvary jsou i písmena na iniciály. Vlastní tvar se nakreslí v mřížce a hned se ukáže na náramku.
- **Chytré rozložení:** motivy můžou být uprostřed, rovnoměrně po délce nebo se opakovat dokola. Řada se sama vystředí, mezery se přizpůsobí délce a šířka drží jednu volnou řadu nahoře i dole. Když se něco nevejde, web řekne, kolik korálků chybí.
- **Náhled jako fotka:** opravdové 3D korálky, odlesky, měkké stíny a hloubka ostrosti. Dá se otáčet, přibližovat, zvětšit přes celou obrazovku a stáhnout jako fotka. Bez WebGL se zobrazí zjednodušený 2D náhled s výběrem a barvením korálků, bez spony a řetízku.
- **Sdílení:** krátký odkaz nese vzor a tvoje změny a posíláš ho sám, třeba přes WhatsApp, na telefonu i s fotkou. Web nikam nic neodesílá ani neobjednává a nemá žádný server.
- **Ukládání:** v Moje návrhy je jen to, co někdo uložil tlačítkem Uložit. Když se mění už uložený návrh, Uložit se zeptá, jestli ho přepsat, nebo uložit změny jako nový, a stejně tak u rozpracovaných. Rozpracovaný návrh se průběžně drží v prohlížeči a neuložené změny, od kterých někdo odešel, čekají v části Rozpracované, kde se drží jen posledních 6. Mezi zařízeními se návrh přenáší odkazem.
- **Pro šití:** přibližovací schéma s kreslením po korálcích, postup po řadách, tisk.
- **Nákupní seznam:** u každého korálku kód, pod kterým se prodává, počet kusů a kolik balení koupit i s rezervou. Celý seznam jde zkopírovat.
- **Porovnání variant:** 2 až 4 uložené návrhy vedle sebe a jeden odkaz, ze kterého si druhý vybere podle čísla.
- **Tmavý režim:** přepínač v hlavičce střídá vzhled podle systému, světlý a tmavý.
- **Předlohy:** vzor je tvar a barevné kombinace jsou uvnitř něj. Dají se filtrovat podle techniky a hledat i bez diakritiky. Je jich 85, z toho 4 tvary se srdíčky s 86 kombinacemi, a začít se dá i od prázdného pásu.

## Ovládání editoru

Na mobilu přepínáš mezi úpravami, schématem a návodem přímo pod náhledem. Klepnutí na korálek tě přenese k jeho barvám. Na počítači můžeš přetažením úchytu mezi náhledem a schématem změnit jejich výšku.

V liště schématu si vybereš barvu pro kreslení. Tlačítka − a + mění přiblížení a klepnutím na procenta se celý vzor vejde do šířky. Nástroj s rukou slouží k posouvání. Krok zpět a znovu najdeš v hlavičce, funguje i Ctrl+Z a Ctrl+Shift+Z (na Macu s Cmd).

## Techniky

Každá technika je jeden modul v `js/techniques/` se stejným rozhraním (`build`, `counts`, `steps`):

| Modul | Co to je |
| --- | --- |
| `peyote.js` | Šitý i tkaný pás z korálků Delica, s rozložením motivů, generátory vzorů a kreslením |
| `tila.js` | Šitý zig-zag z dvoudírkových destiček s okrajovými rokajly |
| `strand.js` | Navlékané náramky, jeden i více pramenů |
| `weaves.js` | Rybí kost, RAW, petrohradský řetízek, spirálový a háčkovaný provaz, kytičky, síťka, makramé, třásně, mozaika, žebříček, tyčinky a písmenka |

Novou techniku přidáš jako další modul a zapíšeš ji do `TECHNIQUES` v `js/core/design.js`. Sada (Duo, Trio) je návrh s víc částmi.

## Kódy korálků a nákupní seznam

Barvy v aplikaci jsou Delica 11/0. Menší a větší Delica má stejné číslo, všechny ostatní korálky Miyuki mají vlastní číslování. Převod je v `js/data/numbers.js` a pochází ze stránek výrobce: [tabulka čísel](https://www.miyuki-beads.co.jp/english/seedbeads/dbseed.html) a [seznam vyráběných barev](https://directory.miyuki-beads.co.jp). Když se barva v daném tvaru nevyrábí nebo pro ni číslo není, `js/core/order.js` najde nejbližší odstín se stejným povrchem a napíše to k ní. Podobnost se počítá podle CIEDE2000 (`js/core/similar.js`).

Váhu počítá `js/core/shopping.js` z počtu korálků na gram, který uvádí [výrobce](https://www.miyuki-beads.co.jp/english/seedbeads/seedgrain.html), a přidává rezervu 10 %.

## Vývoj

Při vývoji se nic nesestavuje, stačí statický server:

```bash
npm start
```

Testy logiky:

```bash
npm test
```

Testy v prohlížeči proklikají aplikaci tak, jak se zveřejní, jako telefon (jádro Safari) a jako počítač (Chrome). Poprvé je potřeba `npm install` a `npx playwright install webkit`.

```bash
npm run test:web
```

## Nové verze

Každá změna v `main` projde na GitHubu oběma druhy testů a zveřejní se, jen když všechny projdou (`.github/workflows/web.yml`). Když některý neprojde, na webu zůstane předchozí verze.

Zveřejňuje se složka `dist`, kterou sestaví `tools/build.mjs`. Všechny soubory jedné verze mají vlastní adresu `v/<verze>/…`, takže se stará a nová verze nemůžou smíchat, ať si je cestou podrží kdokoli. Krátký skript v `index.html` se při otevření a po návratu na stránku zeptá, která verze je venku, a novou načte sám. Rozdělaný návrh se při tom neztratí.

## Vlastní tvary

Nakreslený tvar nosí celou kresbu přímo ve svém identifikátoru (`js/core/drawn.js`). Návrh ani odkaz proto nepotřebují žádné společné úložiště a vlastní tvar uvidí každý, kdo dostane odkaz. Písmena z `js/core/letters.js` vznikají stejně.

## Jak vzniká fotka

`js/engine/stage.js` kreslí korálky přes three.js jako fyzikální materiály (sklo, kov, mat, perleť). Pak průměruje desítky snímků a v každém trochu posune objektiv a světla. Výsledkem jsou skutečně měkké stíny, zastínění mezi korálky a rozostření jako z makro objektivu. Odlesky dělá virtuální fotostudio v `js/engine/studio.js`.

Aby vykreslený korálek odpovídal katalogu, měří `tools/calibrate.html` pro každý povrch, jak jasný vyjde, a výsledek ukládá do `js/engine/calibration.js`. Po změně studia nebo materiálů se musí změřit znovu.

## Zdroje a licence

- Barvy korálků: [craft-color-codes](https://makebead.com) od MakeBead, CC BY 4.0. Hodnoty jsou průměr produktových fotek Miyuki, takže odstíny jsou přibližné.
- Čísla korálků a počty na gram: [MIYUKI](https://www.miyuki-beads.co.jp/english/), stav z 22. 12. 2026.
- [three.js](https://threejs.org), MIT.
- Písma Fraunces a Figtree, SIL Open Font License.
- Miyuki a Delica jsou značky MIYUKI Co., Ltd., projekt s nimi nijak nesouvisí.
