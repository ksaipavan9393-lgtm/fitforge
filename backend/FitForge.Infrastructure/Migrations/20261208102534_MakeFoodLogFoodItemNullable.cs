using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FitForge.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class MakeFoodLogFoodItemNullable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_FoodLogs_FoodItems_FoodItemId",
                table: "FoodLogs");

            migrationBuilder.AlterColumn<int>(
                name: "FoodItemId",
                table: "FoodLogs",
                type: "INTEGER",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "INTEGER");

            migrationBuilder.AddForeignKey(
                name: "FK_FoodLogs_FoodItems_FoodItemId",
                table: "FoodLogs",
                column: "FoodItemId",
                principalTable: "FoodItems",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_FoodLogs_FoodItems_FoodItemId",
                table: "FoodLogs");

            migrationBuilder.AlterColumn<int>(
                name: "FoodItemId",
                table: "FoodLogs",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "INTEGER",
                oldNullable: true);

            migrationBuilder.AddForeignKey(
                name: "FK_FoodLogs_FoodItems_FoodItemId",
                table: "FoodLogs",
                column: "FoodItemId",
                principalTable: "FoodItems",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
