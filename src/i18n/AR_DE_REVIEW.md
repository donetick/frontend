# Arabic and German localization review

Arabic was translated and reviewed before German. Both catalogs now cover all 14 namespaces, including the 56 ready-made routines and the import errors.

## Glossary

| Concept             | Arabic            | German                 |
| ------------------- | ----------------- | ---------------------- |
| Task                | مهمة              | Aufgabe                |
| Circle              | دائرة             | Kreis                  |
| Things              | الأشياء           | Dinge                  |
| Ready-made routines | روتينات جاهزة     | Fertige Routinen       |
| Due date            | الموعد            | Termin                 |
| Mark as done        | وضع علامة الإتمام | Als erledigt markieren |
| Assignment          | الإسناد           | Zuweisung              |
| Taking turns        | بالتناوب          | Reihum                 |
| Needs approval      | بانتظار الموافقة  | Freigabe offen         |
| Reminder            | تذكير             | Erinnerung             |
| Notification        | إشعار             | Benachrichtigung       |
| Label               | وسم               | Label                  |
| History             | السجل             | Verlauf                |
| Skip                | تخطٍ              | Überspringen           |
| Archive             | أرشفة             | Archivieren            |
| Points              | نقاط              | Punkte                 |
| Reward              | مكافأة            | Belohnung              |
| Sync                | مزامنة            | Synchronisierung       |

Arabic uses broadly understood wording and avoids gendered labels where possible. German uses informal `du` and `dein`. Donetick, Donetick Plus and Donetick Bridge retain their names. Import syntax, recurrence expressions and item tokens remain in the parser’s expected format.

## Verification

- In a 360 px browser, reviewed onboarding, starter suggestions, typed entry, reminders, circle invite and pending states, sign-in and sign-up, Home, Today, Upcoming, navigation, search, tasks, task details and creation, date and repeat sheets, assignment, archive, filters, projects, routines, import, timer, history, points, rewards, Things and settings. Arabic checks included mixed-direction names. German checks included longer labels on mobile.
- Loaded and resolved the default setup for all 56 routines in each language and compared the parsed schedules with English. Also checked 40 starter household and interest combinations per language.
- Verified zero missing strings and zero incomplete plural families in both locales. The i18n lint and production build passed. The full Node suite passed 444 tests and reproduced the 29 baseline failures. All 21 targeted localization, onboarding and starter-task tests passed.
- Browser fixtures used local data. Native notification permissions and delivery, live OAuth, the NFC and camera flows, purchases, real server sync and offline replay, and assistive-technology output still need device or service-backed checks. Rare submission and permission states were reviewed from their components or locale use.
- An independent fluent-speaker review is still open for both languages.
