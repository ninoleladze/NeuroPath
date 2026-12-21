namespace NeuroPath.Data.Seed;

/// <summary>
/// Built-in questions for the Help page, grouped by FAQ category name. Only added to a database that has
/// no FAQs yet, so questions written, edited or deleted by admins are never touched.
/// </summary>
internal static class FaqSeed
{
    /// <summary>DisplayOrder is only used when the category does not exist yet.</summary>
    internal sealed record Category(string Name, int DisplayOrder, (string Question, string Answer)[] Faqs);

    internal static readonly Category[] Categories =
    {
        new("General", 1, new[]
        {
            ("What is NeuroPath?",
                "NeuroPath is a free brain-training app. You play short timed games for memory, attention, logic, language and speed, take quizzes and courses about how the brain works, and track your progress, mood and streaks over time."),
            ("Do I need an account?",
                "No. Games, courses, quizzes, brain areas and the leaderboard are open to everyone. With a free account your games earn points, your streak and achievements are saved, and you get the dashboard, daily bonus, mood journal and friends."),
            ("How often should I train?",
                "A little every day works better than a lot once a week. Ten to fifteen minutes a day is a good start. You can set your own daily training goal on your profile page."),
            ("Can brain games make me smarter?",
                "Regular practice makes you better at the skills you train, and a varied routine keeps your mind active. Research does not show that brain games alone raise general intelligence, so combine training with sleep, exercise and learning new things."),
        }),
        new("Account", 2, new[]
        {
            ("I didn't get the verification e-mail. What can I do?",
                "Check your spam or promotions folder first. If it isn't there, try to log in: the login page lets you send a new verification link. The link in the e-mail expires, so always use the newest one."),
            ("How do I reset my password?",
                "Click \"Forgot password?\" on the login page and enter your e-mail address. You will get a link to choose a new password. If you are signed in, you can change it on your profile page instead."),
            ("Can I sign in with Google?",
                "Yes. \"Continue with Google\" creates an account on first use. If you already have an account with the same e-mail address, Google sign-in is linked to it."),
            ("My account is locked after too many attempts.",
                "After 5 wrong passwords in a row the account is locked for 15 minutes to protect it. Wait a quarter of an hour and try again, or reset your password."),
            ("How do I delete my account?",
                "Open your profile page and scroll to \"Delete account\". Enter your password to confirm (accounts made with Google have no password and only need the confirmation). Your profile and personal data are removed and this can't be undone."),
        }),
        new("Exercises", 3, new[]
        {
            ("How are games scored?",
                "Each game gives points for correct answers and speed, and gets harder as you improve. Signed-in players get the points added to their total, their brain-area XP and the game's leaderboard."),
            ("Which games train which brain area?",
                "Open Games and use the brain-area filter, or open a brain area and click \"Train this area\". Each game card shows the main area it trains."),
            ("Can I play on my phone?",
                "Yes. Every game is made for touch screens, and number and word games show their own on-screen keys. Hold the phone upright for the most room."),
        }),
        new("Points & rewards", 6, new[]
        {
            ("How does my streak work?",
                "Your streak grows by one for each day in a row on which you train. Miss a day and it starts again. A streak freeze, which you can win on the daily spin, saves your streak once if you miss a single day."),
            ("What is the daily bonus?",
                "Every day you get a free spin, a reward on the 7-day login calendar and a few mystery chests. Playing games back to back raises a points multiplier. The Bonus page shows the real chances of every prize. Prizes are points and perks only, never money."),
            ("How do I unlock achievements?",
                "Achievements unlock automatically when you reach their goal, for example a number of points, games or days in a row. The Achievements page shows how close you are to each one."),
        }),
        new("Technical", 4, new[]
        {
            ("The app says it can't reach the server.",
                "NeuroPath runs on a free server that goes to sleep when nobody uses it. The first request after a quiet period can take up to a minute. Wait a moment and press Retry."),
            ("Can I use dark mode?",
                "Yes. Use the sun / moon button in the top bar to switch between the light and dark theme. NeuroPath remembers your choice on this device."),
            ("Something is broken. How do I report it?",
                "Sign in and use \"Contact support\" on this Help page. Describe what you did, what you expected and what happened instead. You can follow the status of your request on the same page."),
        }),
    };
}
