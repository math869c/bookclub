# Bogklubben

Åbn `index.html` i din browser. Vælg **Statistik** i menuen, eller åbn `statistik.html` direkte. Siderne er allerede bygget og kan bruges uden en lokal server.

## Sådan opdaterer du klubben

1. Ret bedømmelser og kommentarer i `data/books.json`. Den seneste bog står øverst. Bøgerne vises i filens rækkefølge under **Vores bøger**.
2. Ret `data/current_book.json` for at skifte den nuværende bog. Brug en liste med én bog eller en tom liste `[]`. Dens point tæller ikke med. Når bogen er læst, flytter du den til `books.json`, udfylder point og kommentarer og vælger næste bog.
3. Læg nye forsider i `images/demo/books/`. Brug samme store og små bogstaver i filnavnet og i JSON.
4. Gem filerne. Hvis du arbejder lokalt, skal du køre kommandoen nedenfor fra projektmappen. Opdatér så browseren.

```bash
python generate_html.py
```

Brug Python 3.10 eller nyere. Der er ingen ekstra pakker til byggeriet. På Windows kan du også bruge `py generate_html.py` og på Mac `python3 generate_html.py`.

| Formål | Kommando |
| --- | --- |
| Byg forsiden, alle bog- og medlemssider, anmeldelser og statistik | `python generate_html.py` |
| Byg automatisk, hver gang du gemmer data, en skabelon eller et billede | `python generate_html.py --watch` |
| Gem også hele siden som én transportabel fil med statistik som startside | `python generate_html.py --single` |
| Opdatér også den samlede fil ved hver ændring i data | `python generate_html.py --watch --single` |
| Test beregninger og opdateringer med midlertidige eksempeldata | `python -m unittest discover -s tests` |

Afslut overvågningen med Ctrl+C. Når den samlede fil `Bogklubben.html` ligger i projektets rod, opdaterer generatoren også den ved de næste kørsler. En kopi i en anden mappe er et øjebliksbillede.

## GitHub Pages

Kopiér indholdet af mappen `bookclub` ind i dit eksisterende projekt, inklusive `.github/workflows/static.yml`. Behold din lokale `.git`-mappe. Dit domæne ligger stadig i `CNAME`, og de eksisterende bogadresser er bevaret.

Ved push til `main` kører det medfølgende GitHub Actions-workflow generatoren før udgivelsen. Derefter kan du nøjes med at sende ændringer til de to JSON-filer og eventuelle billeder. Workflowet opdaterer det udgivne website. De lokalt gemte HTML-filer opdateres af Python-kommandoen. Vælg **GitHub Actions** som kilde for Pages, hvis det ikke allerede er valgt.

## Eksempel på en ny bog

```json
{
  "title": "Bogens titel",
  "author": "Forfatterens navn",
  "image": "images/demo/books/bogens_titel.jpg",
  "picked_by": "Mathias",
  "reviewers": ["Nikolaj", "Toke", "Marius", "Mathias", "Oliver"],
  "ratings": [18, 19.5, 23, 21, null],
  "comments": ["", "", "", "Min kommentar", ""],
  "html_link": "bogens_titel.html"
}
```

- Navne, point og kommentarer følger den samme rækkefølge. Der skal være lige mange navne og point. Brug et tomt tekstfelt ved en manglende kommentar. De gamle markeringer med tre bindestreger skjules.
- Brug `null` til en manglende bedømmelse, eller udelad både navn, point og kommentar for den pågældende læser. I `books.json` er 0 en reel bedømmelse. Skalaen går fra 0 til 30. Brug punktum til decimaler i JSON.
- Giv hver bog sit eget filnavn i `html_link`. Det bevarer bogens adresse, hvis du retter titlen.
- Tilføj eventuelt `buy_url` og `goodreads_url` med direkte HTTPS-links. Uden links opretter generatoren søgninger på Saxo og Goodreads ud fra titel og forfatter. Brug `buy_label`, hvis købsknappen skal have sin egen tekst. For *Appelsinpigen* går den til den engelske udgave hos WilliamDam.
- De fem oprindelige medlemmer har faste adresser og billeder i `images/demo/people/`. En ny anmelder får automatisk en side. Brug den samme stavemåde i alle bøger. Et nyt billede erstatter automatisk det tidligere ved næste byg. Oliver bruger stadig jeres oprindelige pladsholder `oliver.jpg`.

## Sådan læser du statistikken

Første graf viser hver læsers gennemsnit eller standardafvigelse. Vælg en læser for at se spænd og median. Afkrydsningsfeltet begrænser den graf til de bøger, alle aktive læsere har bedømt.

Vælg et felt i tabellen eller to navne i **Sammenlign to læsere**. Parrets tal bygger kun på fælles bøger. Den stiplede linje i grafen markerer ens point. Vælg en prik eller en titel for at se begge bedømmelser. Hvis flere bøger ligger i samme punkt, kan du klikke flere gange.

- Klubgennemsnittet vægter hver enkelt bedømmelse ens. Standardafvigelserne beskriver hele den viste gruppe og bruger divisoren N.
- For et par viser pointforskellen den gennemsnitlige absolutte afstand. Vi viser kun Pearsons korrelation ved mindst tre fælles bøger med variation hos begge læsere.
- Under **Bøgerne, der deler os** er forskellen den højeste minus den laveste bedømmelse. Åbn en række for at se de enkelte læsere. Kun bøger med mindst to bedømmelser indgår her.
- En fælles favorit har den højeste samlede score for parret. Ved samme sum vælger vi den mindste forskel. Ved yderligere lighed bruges rækkefølgen i filen.

## Vedligeholdelse

Ret sidernes struktur i `templates/` og udseendet i `layout/styles/`. Generatoren overskriver de byggede HTML-sider. Beregningerne ligger i `club_stats.py`. Statistikken indlejres i siden ved byg, så ingen grafer skal hente data eller en ekstern tjeneste, når du skifter mellem bøger og medlemmer.

Mapperne `images/small/` og `images/medium/` indeholder lette visningskopier. Ændrer du originalen, skifter generatoren automatisk til det nye billede. Du skal kun vedligeholde originalerne.

Det oprindelige Pedggie-design er fra OS Templates. Se `licence.txt` for vilkår og kreditering.
