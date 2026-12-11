# Google and Facebook sign-in

The API exposes `POST /api/auth/google` and `POST /api/auth/facebook`. The browser gets a token from the provider, and the API checks it with Google or Facebook before it signs anyone in. A provider is off, and its button stays hidden, until its settings below are filled in. No client rebuild is needed: the client reads the public ids from `GET /api/auth/external-providers`.

| Setting | Secret? | Where it goes |
|---|---|---|
| `ExternalAuth__GoogleClientId` | No | Render env of the API, User Secrets locally |
| `ExternalAuth__FacebookAppId` | No | Render env of the API, User Secrets locally |
| `ExternalAuth__FacebookAppSecret` | **Yes** | Render env of the API, User Secrets locally. Never commit it. |

## 1. Google

1. Open <https://console.cloud.google.com/>, create a project (for example "NeuroPath").
2. **APIs & Services → OAuth consent screen**: choose *External*, fill in the app name, support e-mail and the privacy policy link `https://neuropath-2xn0.onrender.com/privacy`, then publish the app ("In production").
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type *Web application*.
4. **Authorized JavaScript origins**: add `https://neuropath-2xn0.onrender.com` and `http://localhost:4200`. Redirect URIs are not needed (the button uses a popup).
5. Copy the **Client ID** (ends in `.apps.googleusercontent.com`). The client secret is not used.

## 2. Facebook

1. Open <https://developers.facebook.com/apps>, **Create app** → use case *Authenticate and request data from users with Facebook Login*.
2. **App settings → Basic**: set the privacy policy URL to `https://neuropath-2xn0.onrender.com/privacy` and the user data deletion URL to `https://neuropath-2xn0.onrender.com/privacy#delete`, add an app icon and a category, and add `neuropath-2xn0.onrender.com` to **App domains**.
3. **Facebook Login → Settings**: add `https://neuropath-2xn0.onrender.com/` to *Allowed domains for the JavaScript SDK*, and switch on *Login with the JavaScript SDK*.
4. **Use cases → Customize**: make sure the `email` permission is added.
5. Copy the **App ID** and the **App secret** (App settings → Basic).
6. Switch the app to **Live**. While it is in development mode, only people listed under *App roles* can sign in.

## 3. Local development

```powershell
cd NeuroPath.API
dotnet user-secrets set "ExternalAuth:GoogleClientId" "<client id>"
dotnet user-secrets set "ExternalAuth:FacebookAppId" "<app id>"
dotnet user-secrets set "ExternalAuth:FacebookAppSecret" "<app secret>"
```

## 4. Render

In the API service → **Environment**, add the three `ExternalAuth__…` variables from the table and save. Render redeploys the API, and the buttons appear on the log-in and sign-up pages.

## How accounts are matched

- A returning person is found by their Google or Facebook account id.
- If a NeuroPath account already uses the same confirmed e-mail address, the provider is linked to it and the password keeps working. If that account never confirmed its e-mail, its password is removed, because the provider has just proved who really owns the address.
- Otherwise a new, already-verified account is created and a welcome e-mail is sent. The username comes from the e-mail address.
- Accounts made this way have no password. They can set one with *Forgot password*, and can delete the account from the profile page with the password field left empty.

## Facebook is switched off in the client

Facebook sign-in works for the app's admins and testers while the Meta app is in Development mode. To open it to everyone, the app must be published, and Meta now requires App Review with a **verified business portfolio** for that. Until then the button is hidden with `facebookLogin: false` in `neuropath-client/src/environments/environment*.ts`. The server side stays configured.

To turn it back on after App Review is approved and the app is published, set `facebookLogin: true` in both environment files and redeploy the client. To let specific people sign in before that, add them under **App roles → Testers** in the Meta app.
