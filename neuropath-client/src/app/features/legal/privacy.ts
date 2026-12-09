import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Plain-language privacy policy. Google and Facebook sign-in both require a public link to one. */
@Component({
  selector: 'app-privacy',
  imports: [RouterLink],
  template: `
    <article class="container page legal">
      <span class="eyebrow">Legal</span>
      <h1>Privacy policy</h1>
      <p class="muted">Last updated: 10 December 2026</p>

      <p>
        NeuroPath is a student portfolio project: a brain-training site with games, courses and quizzes. This page
        explains what data it keeps about you and how to remove it.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your e-mail address, username, first and last name, and a password hash if you set a password.</li>
        <li>
          <strong>Google or Facebook sign-in:</strong> if you choose it, we receive your name, e-mail address, profile
          picture and an account id from that provider. We never see your Google or Facebook password and we do not
          post anything on your behalf.
        </li>
        <li><strong>Activity:</strong> game scores, exercise and quiz results, points, streaks and achievements.</li>
        <li><strong>Optional profile information</strong> you add yourself, such as a bio or city.</li>
        <li><strong>Technical data:</strong> the IP address of sign-in requests, kept with your session so stolen sessions can be detected.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To sign you in and keep your progress.</li>
        <li>To show your username and scores on leaderboards, if you have that switched on in your settings.</li>
        <li>To send account e-mails: address confirmation, password reset and a welcome message.</li>
      </ul>
      <p>We do not sell your data, show ads, or share it with anyone except the services that run the site.</p>

      <h2>Services we use</h2>
      <ul>
        <li><strong>Render</strong> hosts the website and API.</li>
        <li><strong>Neon</strong> hosts the PostgreSQL database.</li>
        <li><strong>Brevo</strong> sends the account e-mails.</li>
        <li><strong>Google</strong> and <strong>Facebook</strong> confirm who you are when you use their sign-in buttons.</li>
      </ul>

      <h2 id="delete">Deleting your data</h2>
      <p>
        You can delete your account at any time: sign in, open <a routerLink="/profile">your profile</a> and use
        <strong>Delete account</strong>. If you signed up with Google or Facebook, leave the password field empty.
        This removes your profile, friends, messages and Google or Facebook link straight away, and anonymises the
        scores that remain so they can no longer be tied to you.
      </p>
      <p>
        You can also remove NeuroPath from your Google account (Security → Third-party connections) or your Facebook
        account (Settings → Apps and websites). That stops future sign-ins through that provider; delete the account
        as described above to remove the data we hold.
      </p>

      <h2>Cookies</h2>
      <p>
        NeuroPath itself uses no tracking cookies. It stores your sign-in session and theme choice in your browser's
        local storage. Google's and Facebook's sign-in scripts load only on the log-in and sign-up pages.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about your data? Open an issue on the
        <a href="https://github.com/ninoleladze/NeuroPath/issues" target="_blank" rel="noopener">project's GitHub page</a>.
      </p>
    </article>
  `,
  styles: `
    .legal { max-width: 720px; }
    .legal h1 { margin: 8px 0 4px; }
    .legal h2 { margin: 32px 0 8px; font-size: 1.15rem; }
    .legal p, .legal li { color: var(--text); line-height: 1.65; }
    .legal ul { padding-left: 20px; display: flex; flex-direction: column; gap: 6px; }
  `,
})
export class Privacy {}
