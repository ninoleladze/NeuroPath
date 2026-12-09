using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using NeuroPath.API.Middlewares;
using Npgsql;

namespace NeuroPath.Tests.Http;

public class ExceptionHandlingMiddlewareTests
{
    [Theory]
    [InlineData(PostgresErrorCodes.UniqueViolation, StatusCodes.Status409Conflict)]
    [InlineData(PostgresErrorCodes.ForeignKeyViolation, StatusCodes.Status409Conflict)]
    [InlineData(PostgresErrorCodes.StringDataRightTruncation, StatusCodes.Status400BadRequest)]
    [InlineData(PostgresErrorCodes.DeadlockDetected, StatusCodes.Status500InternalServerError)]
    public async Task PostgresErrors_AreMappedToStatusCodes(string sqlState, int expectedStatus)
    {
        var postgres = new PostgresException("db error", "ERROR", "ERROR", sqlState);
        var middleware = new ExceptionHandlingMiddleware(
            _ => throw new DbUpdateException("save failed", postgres),
            NullLogger<ExceptionHandlingMiddleware>.Instance);
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        await middleware.InvokeAsync(context);

        Assert.Equal(expectedStatus, context.Response.StatusCode);
    }
}
