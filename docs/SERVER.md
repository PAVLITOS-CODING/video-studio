# Online studio: studio.xflow.gr

Οδηγός για να ανέβει το xFlow Studio σε δικό μας server, για εμένα και 2-3 συναδέλφους.
Ο κώδικας είναι έτοιμος. Τα βήματα παρακάτω τα κάνει ένας άνθρωπος, γιατί θέλουν λογαριασμούς και πληρωμές.

## Τι έχουμε στο τέλος

- Ανοίγεις το `https://studio.xflow.gr`, βάζεις το email σου, παίρνεις έναν κωδικό στο email και μπαίνεις.
  Δεν υπάρχουν κωδικοί πρόσβασης να ξεχαστούν. Μπαίνουν μόνο τα email που έχουμε βάλει στη λίστα.
- Ο καθένας βλέπει μόνο τα δικά του βίντεο. Οι διαχειριστές (`STUDIO_ADMINS`) βλέπουν όλα τα βίντεο και το AI Studio.
- Αν ζητήσουν βίντεο δύο άτομα μαζί, φτιάχνονται με τη σειρά. Η σελίδα γράφει «Waiting: 1 videos before yours».
- Ο server είναι κλειστός στο internet: ανοιχτό μένει μόνο το SSH. Η σελίδα φτάνει σε εμάς μέσα από το Cloudflare Tunnel.

### Τι δουλεύει online σήμερα

| Λειτουργία | Online | Γιατί |
|---|---|---|
| Animate a photo (ζωντανεύει μια φωτογραφία ή πινακίδα) | Ναι | Βγαίνει με FFmpeg, χωρίς Remotion |
| Motion design (UI animation, batches από reference videos) | Ναι | Δική μας μηχανή (Playwright) |
| Story video (σενάριο, φωνή, σκηνές) | Όχι ακόμη | Χρειάζεται Remotion, που για εταιρεία πάνω από 3 άτομα θέλει άδεια επί πληρωμή. Ανοίγει μόλις τελειώσει η δική μας μηχανή (`STUDIO_STORY=on`) |
| AI Studio, μέσω fal.ai | Μόνο διαχειριστές | Ξοδεύει χρήματα της εταιρείας |
| Google Flow | Όχι | Είναι προσωπική συνδρομή, μόνο για το desktop |
| xFlow timeline editor | Όχι | Είναι πρόγραμμα των Windows. Online κατεβάζεις το βίντεο |

Το σενάριο το γράφει το Claude μέσω του **εταιρικού API key**, όχι μέσω της συνδρομής Claude Max.
Κάθε κλήση γράφεται στο «Usage & Costs» μαζί με το email του ατόμου που τη ζήτησε.

## Κόστος (μηνιαίο, περίπου)

- Server, Hetzner CX43 (8 vCPU, 16 GB, 160 GB): περίπου €20.50 με ΦΠΑ.
  Αν δεν είναι διαθέσιμος: netcup, περίπου €14, ή Contabo, περίπου $15. Πρέπει να είναι **x86, όχι ARM**, και σε **EU**.
- Cloudflare (DNS, Tunnel, Access για έως 50 άτομα): €0.
- Claude API: πληρώνεις ό,τι χρησιμοποιείς. Βάζουμε όριο στο Console (βήμα 6).
- Domain xflow.gr: το έχουμε ήδη.

## Βήματα

### 1. Cloudflare λογαριασμός και domain (μία φορά)
1. Φτιάξε δωρεάν λογαριασμό στο `dash.cloudflare.com` και πάτα **Add a domain**, γράψε `xflow.gr` και διάλεξε το Free plan.
2. Το Cloudflare σου δίνει δύο nameservers, για παράδειγμα `xxx.ns.cloudflare.com`.
   Μπες στην εταιρεία από όπου αγόρασες το xflow.gr και άλλαξε τους nameservers σε αυτούς τους δύο.
   Για .gr η αλλαγή μπορεί να θέλει μερικές ώρες.
3. Περίμενε μέχρι το Cloudflare να γράψει **Active** για το xflow.gr.

### 2. Αγορά server
1. Hetzner Cloud: **Create server**, Location Falkenstein ή Nuremberg, Image **Ubuntu 24.04**, Type **CX43** (x86).
2. Στο SSH key βάλε το δημόσιο κλειδί του PC σου. Αν δεν έχεις, στο PowerShell τρέξε `ssh-keygen` και μετά βάλε το περιεχόμενο του `~\.ssh\id_ed25519.pub`.
3. Σημείωσε την IP του server.

### 3. Εγκατάσταση (μία εντολή)
Από το PowerShell του PC σου:
```powershell
ssh root@IP_TOU_SERVER
```
Και μέσα στον server:
```bash
curl -fsSL https://raw.githubusercontent.com/PAVLITOS-CODING/video-studio/main/deploy/install-server.sh -o install-server.sh
sudo bash install-server.sh
```
Θέλει περίπου 10-15 λεπτά: Node, FFmpeg, Python, μοντέλα φωνής και εικόνας, browser για το motion design.
Το repository πρέπει να είναι public, αλλιώς ο server χρειάζεται deploy key. Αν είναι private, πες μου να το ρυθμίσουμε.

### 4. Cloudflare Access (ποιοι μπαίνουν)
1. Στο `one.dash.cloudflare.com` (Zero Trust) διάλεξε ένα team name, για παράδειγμα `xflow`, και το Free plan.
   Το team domain σου είναι `xflow.cloudflareaccess.com`.
2. **Access → Applications → Add an application → Self-hosted**.
   Application domain: `studio.xflow.gr`. Policy: **Allow**, Include **Emails**, και γράψε τα email των συναδέλφων και το δικό σου.
   Login method: **One-time PIN**.
3. Άνοιξε την εφαρμογή και αντίγραψε το **Application Audience (AUD) Tag**.

### 5. Cloudflare Tunnel (πώς φτάνει η σελίδα στον server)
1. Zero Trust → **Networks → Tunnels → Create a tunnel → Cloudflared**, όνομα `xflow-studio`.
2. Αντίγραψε το token, δηλαδή το μεγάλο κείμενο μετά το `--token` στην εντολή εγκατάστασης.
3. Public hostname: subdomain `studio`, domain `xflow.gr`, service **HTTP** `localhost:4173`.
4. Στον server:
```bash
sudo TUNNEL_TOKEN='ΤΟ_TOKEN' bash /opt/xflow-studio/app/deploy/install-server.sh
```

### 6. Ρυθμίσεις του studio
1. Στο `console.anthropic.com`, μέσα στον λογαριασμό της εταιρείας: **API keys → Create key**.
   Στο **Limits** βάλε μηνιαίο όριο, για παράδειγμα $50.
2. Στον server:
```bash
sudo nano /etc/xflow-studio/studio.env
```
   Συμπλήρωσε τα `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `STUDIO_ADMINS` (το δικό σου email) και `ANTHROPIC_API_KEY`.
   Αποθήκευσε με Ctrl+O, Enter, Ctrl+X.
3. Επανεκκίνησε το studio:
```bash
sudo systemctl restart xflow-studio
```
4. Άνοιξε το `https://studio.xflow.gr`.

Το αρχείο με τα κλειδιά το διαβάζουν μόνο ο root και το studio. Δεν μπαίνει ποτέ στο git και ποτέ στον browser.

## Καθημερινά

- **Ενημέρωση** σε νέα έκδοση του κώδικα: `sudo bash /opt/xflow-studio/app/deploy/install-server.sh`
- **Κατάσταση**: `systemctl status xflow-studio`
- **Μηνύματα / λάθη**: `journalctl -u xflow-studio -f`
- **Νέος συνάδελφος**: Cloudflare Zero Trust → Access → Applications → studio → Policy → πρόσθεσε το email του.
  Στον server δεν χρειάζεται καμία αλλαγή.
- **Αποχώρηση συναδέλφου**: σβήσε το email του από την Policy. Τα βίντεά του μένουν και τα βλέπουν οι διαχειριστές.
- **Backup**: ενεργοποίησε τα Backups του Hetzner (+20%) ή αντέγραψε τον φάκελο `/opt/xflow-studio/app/jobs` και τα `studio-data`.

## Ασφάλεια

- Χωρίς έγκυρο Cloudflare Access token ο server απαντά 401 σε όλα, ακόμη και σε κάποιον που βρει την IP.
  Το token ελέγχεται με τα δημόσια κλειδιά του Cloudflare: υπογραφή RS256, AUD, issuer και λήξη.
- Ο server ακούει μόνο στο `127.0.0.1:4173`. Το firewall αφήνει ανοιχτό μόνο το SSH.
- Η υπηρεσία τρέχει ως χρήστης `studio`, χωρίς δικαιώματα root, και γράφει μόνο στον φάκελό της.
- Αν κάποια ρύθμιση λείπει, το studio δεν ξεκινά και γράφει τι λείπει. Ποτέ δεν ξεκινά «ανοιχτό».

## Για developers
- Ο κώδικας του online mode: `studio/ui/access.mjs` (sign-in, ποιος βλέπει τι), `studio/ui/server.mjs` (ουρά, `SERVER`), `studio/lib/claudeapi.mjs` (Claude API αντί για `claude -p`), `studio/lib/animateonly.mjs` (animate χωρίς Remotion), `studio/gen/core/secrets.mjs` (AES-256-GCM στο Linux).
- Εγκατάσταση: `deploy/install-server.sh`, `deploy/xflow-studio.service`, `deploy/studio.env.example`.
- Τεστ: `node --test studio/test/online.test.mjs`.
- Το Chromium του motion design δεν έχει ακόμη καρφωμένο checksum για Linux.
  Η πρώτη εγκατάσταση το γράφει στο `tools/motion/browsers/local-lock.json`. Πρόσθεσέ το στο `tools/motion/chromium.lock.json`.
