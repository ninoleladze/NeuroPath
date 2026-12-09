namespace NeuroPath.Core.Interfaces;

/// <summary>Random numbers behind a seam so prize draws can be tested.</summary>
public interface IRandomSource
{
    /// <summary>Returns an integer in [0, maxExclusive).</summary>
    int Next(int maxExclusive);
}

public sealed class SystemRandomSource : IRandomSource
{
    public int Next(int maxExclusive) => Random.Shared.Next(maxExclusive);
}
