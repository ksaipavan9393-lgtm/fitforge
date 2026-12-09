using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FitForge.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class FixSchemaAndWorkoutExercise : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ExerciseMuscles_Exercises_ExerciseId1",
                table: "ExerciseMuscles");

            migrationBuilder.DropIndex(
                name: "IX_ExerciseMuscles_ExerciseId1",
                table: "ExerciseMuscles");

            migrationBuilder.DropColumn(
                name: "ExerciseId1",
                table: "ExerciseMuscles");

            migrationBuilder.AddColumn<string>(
                name: "Notes",
                table: "WorkoutExercises",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Reps",
                table: "WorkoutExercises",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Sets",
                table: "WorkoutExercises",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<double>(
                name: "Weight",
                table: "WorkoutExercises",
                type: "REAL",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PasswordResetToken",
                table: "Users",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PasswordResetTokenExpiry",
                table: "Users",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Age",
                table: "UserProfiles",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CarbsTargetG",
                table: "UserProfiles",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DailyCalories",
                table: "UserProfiles",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "FatTargetG",
                table: "UserProfiles",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Notes",
                table: "UserProfiles",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ProteinTargetG",
                table: "UserProfiles",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "TargetWeight",
                table: "UserProfiles",
                type: "REAL",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DietaryPreferences",
                table: "UserPreferences",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Notes",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "Reps",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "Sets",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "Weight",
                table: "WorkoutExercises");

            migrationBuilder.DropColumn(
                name: "PasswordResetToken",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "PasswordResetTokenExpiry",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "Age",
                table: "UserProfiles");

            migrationBuilder.DropColumn(
                name: "CarbsTargetG",
                table: "UserProfiles");

            migrationBuilder.DropColumn(
                name: "DailyCalories",
                table: "UserProfiles");

            migrationBuilder.DropColumn(
                name: "FatTargetG",
                table: "UserProfiles");

            migrationBuilder.DropColumn(
                name: "Notes",
                table: "UserProfiles");

            migrationBuilder.DropColumn(
                name: "ProteinTargetG",
                table: "UserProfiles");

            migrationBuilder.DropColumn(
                name: "TargetWeight",
                table: "UserProfiles");

            migrationBuilder.DropColumn(
                name: "DietaryPreferences",
                table: "UserPreferences");

            migrationBuilder.AddColumn<int>(
                name: "ExerciseId1",
                table: "ExerciseMuscles",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ExerciseMuscles_ExerciseId1",
                table: "ExerciseMuscles",
                column: "ExerciseId1");

            migrationBuilder.AddForeignKey(
                name: "FK_ExerciseMuscles_Exercises_ExerciseId1",
                table: "ExerciseMuscles",
                column: "ExerciseId1",
                principalTable: "Exercises",
                principalColumn: "Id");
        }
    }
}
