namespace NeuroPath.Core.Enums;

/// <summary>Which challenges the admin list shows.</summary>
public enum ChallengeListFilter
{
    /// <summary>Active and not ended yet: running now or starting later.</summary>
    Current,
    /// <summary>Active, but the end date has passed.</summary>
    Ended,
    /// <summary>Switched off by an admin (hidden from players).</summary>
    Inactive,
    All
}
