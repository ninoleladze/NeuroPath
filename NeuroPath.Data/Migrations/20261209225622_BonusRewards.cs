using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace NeuroPath.Data.Migrations
{
    /// <inheritdoc />
    public partial class BonusRewards : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "BonusStates",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<string>(type: "text", nullable: false),
                    LastSpinDay = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    CalendarDay = table.Column<int>(type: "integer", nullable: false),
                    LastClaimDay = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    Combo = table.Column<int>(type: "integer", nullable: false),
                    LastGameAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    BoostUntil = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    ChestsSinceEpic = table.Column<int>(type: "integer", nullable: false),
                    ChestDay = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    ChestsToday = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BonusStates", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BonusStates_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BonusStates_UserId",
                table: "BonusStates",
                column: "UserId",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BonusStates");
        }
    }
}
