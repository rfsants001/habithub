<p align="center">
  <img src=".github/assets/pulse.png" width="100%" alt="HabitHub Pulse — Your habits, at your pace." />
</p>

<p align="center">
  <strong>Track daily habits, weekly goals and measurable progress on your own device.</strong><br/>
  English and Brazilian Portuguese · Local SQLite storage · No account required
</p>

<p align="center">
  <a href="https://github.com/rfsants001/habithub/releases/download/v0.2.1/HabitHub-Windows-x64-Setup.exe"><img src=".github/assets/windows.png" width="234" alt="Download the Windows x64 installer" /></a>
  &nbsp;
  <a href="https://github.com/rfsants001/habithub/releases/download/v0.2.1/HabitHub-macOS-arm64.zip"><img src=".github/assets/macos.png" width="234" alt="Download HabitHub for macOS on Apple Silicon" /></a>
</p>

<p align="center">
  <a href="https://github.com/rfsants001/habithub/releases/download/v0.2.1/HabitHub-macOS-x64.zip">Intel Mac</a> ·
  <a href="https://github.com/rfsants001/habithub/releases/tag/v0.2.1">Release notes &amp; checksums</a> ·
  <a href="#self-host-the-web-app">Self-host with Docker</a>
</p>

## See HabitHub in action

https://github.com/user-attachments/assets/3d48a365-8fc3-47b5-976e-bb6323f382eb

[Download the English tour (MP4, 1:49)](https://github.com/rfsants001/habithub/releases/download/v0.2.1/HabitHub-Pulse-EN.mp4) · [Mobile preview](.github/assets/mobile.png)

| Time | Screen | What happens |
| --- | --- | --- |
| 0:00 | **Today** | Filter the morning routine, switch chart types, complete a workout and log water intake. |
| 0:24 | **Progress** | Check weekly goals, compare 14 and 28 days of activity and review achievements. |
| 0:35 | **History** | Open a workout note, explore the yearly heatmap and compare monthly totals. |
| 0:48 | **Organize** | Find preferences for reminders, language, themes and motion. |
| 0:49 | **Preferences → Language** | Switch from English to Brazilian Portuguese and back without reloading the app. |
| 0:57 | **Organize** | Try different themes, reorder and pause habits, edit a category and find the backup controls. |
| 1:30 | **New habit** | Create an evening guitar practice habit, choose an icon and check it off. |

<details>
<summary>Preview the tour without a video player</summary>

[![HabitHub in English, from a daily check-in to the calendar and language settings](.github/assets/preview.webp)](https://github.com/rfsants001/habithub/releases/download/v0.2.1/HabitHub-Pulse-EN.mp4)

</details>

## Get started

**Windows x64** — Run the installer, then open **HabitHub** from the Start menu. It installs for the current user.

**macOS** — The main button is for Apple Silicon. For an Intel processor, use the Intel Mac link above. Extract the ZIP and move HabitHub.app to Applications.

These desktop builds include the API and SQLite. They run offline without Node.js, Docker or a separate server. The Windows build was tested locally. The macOS builds were cross-packaged and have not been tested on a Mac. The installer has no publisher certificate and the Mac apps are ad hoc signed without Apple notarization. Your OS may block them.

### Your first week

HabitHub starts in Brazilian Portuguese. On the web or desktop, open **Organizar → Preferências → Idioma** and select **English**. To switch back, open **Organize → Preferences → Language**. Each browser profile and desktop installation remembers its own choice. Habit names, categories and notes stay as you entered them.

<details>
<summary>English and Brazilian Portuguese controls</summary>

| English | Portuguese |
| --- | --- |
| Today | Hoje |
| Progress | Evolução |
| History | Histórico |
| Organize | Organizar |
| Preferences | Preferências |
| Language | Idioma |
| New habit | Novo hábito |
| Every day | Todo dia |
| A few days a week | Alguns dias por semana |
| Complete | Concluir |
| Log progress | Registrar |
| Undo | Desfazer |
| Download backup | Baixar backup |
| Import backup | Importar backup |

</details>

1. Go to **Today** and select **New habit**. Pick a name, category and icon. Choose **Every day** or **A few days a week**. A goal of three workouts a week counts as complete when you exercise on three different days from Monday through Sunday.
2. Select **Complete** when you finish. For goals measured in units, select **Log progress** and enter your total for the day. If you drank 500 ml and then another 250 ml, enter **750 ml**. Partial progress stays in your history.
3. You earn 10 XP for each habit you complete and level up every 100 XP. Select **Undo** to reverse a check-in, or open the habit menu to log an earlier date.
4. In **Organize**, turn on reminders and set a time when editing a habit. Keep the app open for reminders. Vacation mode pauses your routine through the selected date and preserves streaks.

## Back up or move your data

Each desktop installation and self-hosted server has a separate database. There is no automatic sync between them.

- **Export** your data by selecting **Organize → Backup → Download backup**. Wait for any pending offline check-ins to sync first. Keep the JSON private because it includes your notes.
- **Restore** your data on an empty installation by selecting **Organize → Import backup**. Review the counts before confirming. The interface accepts files up to 15 MB. Restore before creating any categories.
- **Update** after exporting a backup. Install the new desktop build over the previous one, or pull the updated source and rerun Docker Compose. Database migrations run at startup.

## Self-host the web app

Install Git and [Docker Compose](https://docs.docker.com/compose/install/), then run

```sh
git clone https://github.com/rfsants001/habithub.git
cd habithub
docker compose up -d --build
```

Open [localhost:8080](http://localhost:8080). Compose stores data in the `habits` volume. Set `HABITHUB_PORT` or `TZ` in `.env` to change the default port or the `America/Sao_Paulo` time zone.

The default binding is `127.0.0.1`. This is a single-user app without authentication. Keep it private. For phone access, use a private network or an authenticated HTTPS proxy.

Open the production web app online over HTTPS or localhost before using it offline. Compatible browsers can install it as a PWA. Offline check-ins stay in that browser until you reconnect. Editing habits, detailed history and backups need the API.

## Develop locally

Use Node.js 24 and npm. The UI uses React, TypeScript, Motion, Inter and Lucide. The API uses Fastify, Drizzle and SQLite. Electron bundles both into the desktop app.

```sh
npm run setup
npm run dev
```

Open [localhost:5173](http://localhost:5173). The API defaults to port 3000 and `api/habithub.db`. Run `npm run verify` for type checks, lint and API tests, then `npm run build` for the production web app.

```sh
npm --prefix desktop ci
npm --prefix desktop start
```

Run `npm --prefix desktop test` for the Electron smoke test with a temporary profile. Use `npm --prefix desktop run package` to build for the current platform. After packaging Windows x64, run `node installer.mjs` from `desktop/` with NSIS 3 on your PATH to generate the installer.

[MIT license](LICENSE)
