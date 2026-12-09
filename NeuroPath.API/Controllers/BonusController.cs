using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.DTOs.Bonus;

namespace NeuroPath.API.Controllers;

/// <summary>Daily spin, login calendar and the player's combo/boost/chest status.</summary>
[Authorize]
[Route("api/bonus")]
public class BonusController : ApiControllerBase
{
    private readonly IBonusService _bonus;

    public BonusController(IBonusService bonus) => _bonus = bonus;

    [HttpGet]
    public async Task<ActionResult<BonusStatusDto>> GetStatus() => Ok(await _bonus.GetStatusAsync(CurrentUserId));

    [HttpPost("spin")]
    public async Task<ActionResult<SpinResultDto>> Spin() => Ok(await _bonus.SpinAsync(CurrentUserId));

    [HttpPost("daily")]
    public async Task<ActionResult<DailyRewardResultDto>> ClaimDaily() => Ok(await _bonus.ClaimDailyAsync(CurrentUserId));
}
