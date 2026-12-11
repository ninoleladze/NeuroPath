// Used by `ng serve`. Points at the API running locally with the "https" launch profile
// (Visual Studio default). With `dotnet run --launch-profile http` use http://localhost:5026.
export const environment = {
  production: false,
  apiUrl: 'https://localhost:7054',
  // Facebook sign-in stays hidden until the Meta app passes App Review (needs a verified business).
  facebookLogin: false,
};
