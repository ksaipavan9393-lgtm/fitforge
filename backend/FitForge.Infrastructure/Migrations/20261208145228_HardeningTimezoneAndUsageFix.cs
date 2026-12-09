using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FitForge.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class HardeningTimezoneAndUsageFix : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_WorkoutExercises_Exercises_ExerciseId",
                table: "WorkoutExercises");

            migrationBuilder.DropIndex(
                name: "IX_WorkoutPlans_UserId",
                table: "WorkoutPlans");

            migrationBuilder.DropIndex(
                name: "IX_WaterLogs_UserId",
                table: "WaterLogs");

            migrationBuilder.DropIndex(
                name: "IX_ProgressPhotos_UserId",
                table: "ProgressPhotos");

            migrationBuilder.DropIndex(
                name: "IX_Notifications_UserId",
                table: "Notifications");

            migrationBuilder.DropIndex(
                name: "IX_FoodLogs_UserId",
                table: "FoodLogs");

            migrationBuilder.DropIndex(
                name: "IX_DailyActivities_UserId",
                table: "DailyActivities");

            migrationBuilder.DropIndex(
                name: "IX_ConnectedHealthSources_UserId",
                table: "ConnectedHealthSources");

            migrationBuilder.DropIndex(
                name: "IX_AIConversations_UserId",
                table: "AIConversations");

            migrationBuilder.AddColumn<DateOnly>(
                name: "LogDate",
                table: "WaterLogs",
                type: "TEXT",
                nullable: false,
                defaultValue: new DateOnly(1, 1, 1));

            migrationBuilder.AddColumn<int>(
                name: "FailedLoginAttempts",
                table: "Users",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateOnly>(
                name: "LogDate",
                table: "FoodLogs",
                type: "TEXT",
                nullable: false,
                defaultValue: new DateOnly(1, 1, 1));

            migrationBuilder.Sql(
                "UPDATE FoodLogs SET LogDate = substr(CreatedOn, 1, 10) WHERE LogDate = '0001-01-01' AND length(CreatedOn) >= 10;");
            migrationBuilder.Sql(
                "UPDATE WaterLogs SET LogDate = substr(DrinkTime, 1, 10) WHERE LogDate = '0001-01-01' AND length(DrinkTime) >= 10;");
            migrationBuilder.Sql(
                "DELETE FROM DailyActivities WHERE Id NOT IN (SELECT MAX(Id) FROM DailyActivities GROUP BY UserId, Date);");

            migrationBuilder.CreateIndex(
                name: "IX_WorkoutPlans_UserId_IsActive",
                table: "WorkoutPlans",
                columns: new[] { "UserId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_WaterLogs_UserId_LogDate",
                table: "WaterLogs",
                columns: new[] { "UserId", "LogDate" });

            migrationBuilder.CreateIndex(
                name: "IX_ProgressPhotos_UserId_DateTaken",
                table: "ProgressPhotos",
                columns: new[] { "UserId", "DateTaken" });

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_UserId_IsRead",
                table: "Notifications",
                columns: new[] { "UserId", "IsRead" });

            migrationBuilder.CreateIndex(
                name: "IX_FoodLogs_UserId_CreatedOn",
                table: "FoodLogs",
                columns: new[] { "UserId", "CreatedOn" });

            migrationBuilder.CreateIndex(
                name: "IX_FoodLogs_UserId_LogDate",
                table: "FoodLogs",
                columns: new[] { "UserId", "LogDate" });

            migrationBuilder.CreateIndex(
                name: "IX_DailyActivities_UserId_Date",
                table: "DailyActivities",
                columns: new[] { "UserId", "Date" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ConnectedHealthSources_UserId_SourceName",
                table: "ConnectedHealthSources",
                columns: new[] { "UserId", "SourceName" });

            migrationBuilder.CreateIndex(
                name: "IX_AIConversations_UserId_IsDeleted",
                table: "AIConversations",
                columns: new[] { "UserId", "IsDeleted" });

            migrationBuilder.AddForeignKey(
                name: "FK_WorkoutExercises_Exercises_ExerciseId",
                table: "WorkoutExercises",
                column: "ExerciseId",
                principalTable: "Exercises",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_WorkoutExercises_Exercises_ExerciseId",
                table: "WorkoutExercises");

            migrationBuilder.DropIndex(
                name: "IX_WorkoutPlans_UserId_IsActive",
                table: "WorkoutPlans");

            migrationBuilder.DropIndex(
                name: "IX_WaterLogs_UserId_LogDate",
                table: "WaterLogs");

            migrationBuilder.DropIndex(
                name: "IX_ProgressPhotos_UserId_DateTaken",
                table: "ProgressPhotos");

            migrationBuilder.DropIndex(
                name: "IX_Notifications_UserId_IsRead",
                table: "Notifications");

            migrationBuilder.DropIndex(
                name: "IX_FoodLogs_UserId_CreatedOn",
                table: "FoodLogs");

            migrationBuilder.DropIndex(
                name: "IX_FoodLogs_UserId_LogDate",
                table: "FoodLogs");

            migrationBuilder.DropIndex(
                name: "IX_DailyActivities_UserId_Date",
                table: "DailyActivities");

            migrationBuilder.DropIndex(
                name: "IX_ConnectedHealthSources_UserId_SourceName",
                table: "ConnectedHealthSources");

            migrationBuilder.DropIndex(
                name: "IX_AIConversations_UserId_IsDeleted",
                table: "AIConversations");

            migrationBuilder.DropColumn(
                name: "LogDate",
                table: "WaterLogs");

            migrationBuilder.DropColumn(
                name: "FailedLoginAttempts",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "LogDate",
                table: "FoodLogs");

            migrationBuilder.CreateIndex(
                name: "IX_WorkoutPlans_UserId",
                table: "WorkoutPlans",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_WaterLogs_UserId",
                table: "WaterLogs",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_ProgressPhotos_UserId",
                table: "ProgressPhotos",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_UserId",
                table: "Notifications",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_FoodLogs_UserId",
                table: "FoodLogs",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_DailyActivities_UserId",
                table: "DailyActivities",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_ConnectedHealthSources_UserId",
                table: "ConnectedHealthSources",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_AIConversations_UserId",
                table: "AIConversations",
                column: "UserId");

            migrationBuilder.AddForeignKey(
                name: "FK_WorkoutExercises_Exercises_ExerciseId",
                table: "WorkoutExercises",
                column: "ExerciseId",
                principalTable: "Exercises",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
