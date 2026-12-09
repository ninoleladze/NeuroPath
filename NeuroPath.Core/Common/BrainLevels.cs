namespace NeuroPath.Core.Common;

/// <summary>
/// Brain-area level curve: level 2 at 100 XP, and each next level costs 50 XP more than the last
/// (100, 150, 200, …), so early levels come quickly and later ones take real training.
/// </summary>
public static class BrainLevels
{
    private const int FirstStep = 100;
    private const int StepIncrease = 50;

    /// <summary>XP needed to go from <paramref name="level"/> to the next level.</summary>
    public static int Cost(int level) => FirstStep + StepIncrease * (Math.Max(1, level) - 1);

    /// <summary>Total XP at which <paramref name="level"/> starts (level 1 starts at 0).</summary>
    public static int StartOf(int level)
    {
        var total = 0;
        for (var l = 1; l < level; l++) total += Cost(l);
        return total;
    }

    public static int LevelFor(int experience)
    {
        var level = 1;
        var remaining = Math.Max(0, experience);
        while (remaining >= Cost(level))
        {
            remaining -= Cost(level);
            level++;
        }
        return level;
    }
}
