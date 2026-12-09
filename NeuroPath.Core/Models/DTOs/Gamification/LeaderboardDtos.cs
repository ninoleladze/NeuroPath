namespace NeuroPath.Core.Models.DTOs.Gamification;

public static class BoardKinds
{
    public const string Game = "game";
    public const string Quiz = "quiz";
}

/// <summary>One player's best result on a single game (exercise) or quiz.</summary>
public class BoardEntryDto
{
    public int Rank { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    /// <summary>Best game score, or best quiz result in percent.</summary>
    public decimal Score { get; set; }
    /// <summary>Accuracy of that best game run (games only).</summary>
    public decimal? Accuracy { get; set; }
    /// <summary>Seconds the best quiz attempt took (quizzes only).</summary>
    public int? Seconds { get; set; }
    public int Plays { get; set; }
    public DateTime AchievedAt { get; set; }
}

public class BoardDto
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Kind { get; set; } = BoardKinds.Game;
    public int Players { get; set; }
    public List<BoardEntryDto> Entries { get; set; } = [];
    /// <summary>The signed-in player's own row, when they have played (even outside the top list).</summary>
    public BoardEntryDto? Me { get; set; }
}

/// <summary>Who currently holds #1 on a game or quiz.</summary>
public class ChampionDto
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Kind { get; set; } = BoardKinds.Game;
    public int Players { get; set; }
    public BoardEntryDto? Champion { get; set; }
    /// <summary>The signed-in player's rank on this board, if they have played.</summary>
    public int? MyRank { get; set; }
}

public class ChampionsDto
{
    public List<ChampionDto> Games { get; set; } = [];
    public List<ChampionDto> Quizzes { get; set; } = [];
}

public class StreakEntryDto
{
    public int Rank { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public int Days { get; set; }
}

public class StreakBoardDto
{
    public List<StreakEntryDto> Current { get; set; } = [];
    public List<StreakEntryDto> Longest { get; set; } = [];
}
