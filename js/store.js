/**
 * store.js
 * Handles all data persistence via localStorage.
 */

const STORE_KEY = 'ironlog_db_v1';

const INITIAL_DATA = {
    exercises: [
    {
        "id": "a1e417e6-a403-4220-8e9e-dbe885d25b4f",
        "name": "Swing",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Glutes",
            "Hamstrings",
            "Lower Back"
        ],
        "movement": "Hinge",
        "split": "bilateral"
    },
    {
        "id": "09285e04-673e-4263-9fef-84f4beed7e0a",
        "name": "Snatch",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Whole Body",
        "specificMuscles": [
            "Forearms",
            "Front Delts",
            "Glutes",
            "Hamstrings",
            "Lats",
            "Lower Back",
            "Traps"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "6d85a28c-e212-4bec-b8d1-8c29869f0e6e",
        "name": "Clean",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Whole Body",
        "specificMuscles": [
            "Forearms",
            "Front Delts",
            "Glutes",
            "Hamstrings",
            "Lats",
            "Lower Back",
            "Traps"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "a217c575-4d6f-4511-a9fd-b92db58f9bd5",
        "name": "Jerk",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Whole Body",
        "specificMuscles": [
            "Front Delts",
            "Quadriceps",
            "Triceps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "65db3748-7c6b-4476-990e-569ffc5ab82b",
        "name": "Squat",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Lower Back",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "bilateral"
    },
    {
        "id": "6459dc42-9eb6-4fbe-9212-49c567d2337c",
        "name": "Strict Press",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts",
            "Side Delts",
            "Traps",
            "Triceps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "112e1384-ac6b-4048-a4e9-ec48b8a14a9f",
        "name": "Floor Press",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "5ffbaa68-4e4e-47d8-b50d-d8597fffd1c2",
        "name": "Turkish Get-Up",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Whole Body",
        "specificMuscles": [
            "Abdominals",
            "Front Delts",
            "Glutes",
            "Hip Flexors",
            "Lower Back",
            "Side Delts"
        ],
        "movement": "",
        "split": "unilateral"
    },
    {
        "id": "9fb970bf-2e92-45c5-93ad-960311e95d87",
        "name": "Windmill",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Whole Body",
        "specificMuscles": [
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Side Delts"
        ],
        "movement": "Hinge",
        "split": "unilateral"
    },
    {
        "id": "23a613bd-b3bf-49e2-ac24-48490949599a",
        "name": "Renegade Row",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Front Delts",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "661e4ddf-fd76-4fdf-a0e2-f08649914e9a",
        "name": "Thruster",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Whole Body",
        "specificMuscles": [
            "Front Delts",
            "Glutes",
            "Hamstrings",
            "Quadriceps",
            "Triceps"
        ],
        "movement": "Squat",
        "split": "unilateral"
    },
    {
        "id": "fdf3768e-c466-44f9-93b8-cc30b3492cbd",
        "name": "Deadlift",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Forearms",
            "Glutes",
            "Hamstrings",
            "Lower Back",
            "Traps"
        ],
        "movement": "Hinge",
        "split": "unilateral"
    },
    {
        "id": "5c32802d-6f04-4f6f-858f-049762e626e1",
        "name": "Lateral Raise",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Side Delts",
            "Traps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "603e2ea3-623d-42f7-808c-de8c22a03135",
        "name": "Tricep Extension",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Triceps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "28bf6378-054a-4031-ae60-c8449b967efe",
        "name": "Halo",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Whole Body",
        "specificMuscles": [
            "Front Delts",
            "Rotator Cuff"
        ],
        "movement": "",
        "split": "bilateral"
    },
    {
        "id": "ff8181cc-9984-4bef-9db3-014fb91fefd3",
        "name": "Bench Press",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "63543c02-5b5e-44f2-a5a3-a108af73d3a3",
        "name": "Bench Press",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "e55d7bf7-b92f-4749-98fc-99ea36fd4719",
        "name": "Incline Bench Press",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "8d36ede3-843b-4355-b139-bb743c32e462",
        "name": "Incline Bench Press",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "0bf50dba-ef6b-451b-a685-1aa64a2deec0",
        "name": "Decline Bench Press",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Lower Chest",
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "84fa849f-0be4-474f-94fd-6c4851ed8d98",
        "name": "Squat",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Lower Back",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "bilateral"
    },
    {
        "id": "ead8d032-2f59-4626-be2c-5f19985f6c42",
        "name": "Deadlift",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Forearms",
            "Glutes",
            "Hamstrings",
            "Lower Back",
            "Traps"
        ],
        "movement": "Hinge",
        "split": "bilateral"
    },
    {
        "id": "64423108-bf80-457a-8a4f-1c3e513aa53b",
        "name": "Romanian Deadlift",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Forearms",
            "Glutes",
            "Hamstrings",
            "Lower Back",
            "Traps"
        ],
        "movement": "Hinge",
        "split": "bilateral"
    },
    {
        "id": "a49d0776-adea-427b-a3a6-dc6ce7ae3648",
        "name": "Romanian Deadlift",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Forearms",
            "Glutes",
            "Hamstrings",
            "Lower Back",
            "Traps"
        ],
        "movement": "Hinge",
        "split": "bilateral"
    },
    {
        "id": "a4128b4a-e9ad-4f9e-b98b-98032f4433bc",
        "name": "Overhead Press",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts",
            "Side Delts",
            "Traps",
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "9ef051d3-078d-4b66-a36f-e02942e47cc2",
        "name": "Bicep Curl",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "5add268b-7e30-4e9a-b4aa-20d70b581166",
        "name": "Bicep Curl",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "3083e3fa-d52c-49e4-b86f-787031ee4ade",
        "name": "Hammer Curl",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "f8b1bc4d-1110-4b50-8acb-5fa041451bd1",
        "name": "Concentration Curl",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "46432e8d-4fa6-4c34-8feb-74959b3196e3",
        "name": "Preacher Curl",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "91125159-d894-485d-a77a-639bf4d49d93",
        "name": "Close Grip Bench Press",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "1eff9ab7-856d-4fbc-994d-f9b8217d46cd",
        "name": "Tricep Kickback",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Triceps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "89fe6b0c-b5b2-4185-a6bf-9fcbd8c35c79",
        "name": "Overhead Tricep Press",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts",
            "Side Delts",
            "Traps",
            "Triceps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "98f9eb72-58ac-4040-b0a9-4305476208c2",
        "name": "Bent Over Row",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "5e8670c6-9dbe-440a-8ea0-71044830e42a",
        "name": "Single Arm Row",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "b8b1b74c-9f95-490e-9f41-68b3e442a17a",
        "name": "Lunge",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Calves",
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "unilateral"
    },
    {
        "id": "8704bbd4-1bca-4729-a386-c8b405088401",
        "name": "Lat Pulldown (Wide Grip)",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Forearms",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "7b303c2b-de46-4c5f-b7d3-59392096498e",
        "name": "Lat Pulldown",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Forearms",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "0ec76ad6-ed4b-4061-8249-5e08e8304051",
        "name": "Bicep Curl",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "379cb512-9e3c-48c9-9b1c-ca12eeb9e4d2",
        "name": "Bicep Curl",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "e44cd3c8-2b9a-4a4c-b64f-29b98931241d",
        "name": "Tricep Pressdown",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Triceps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "9fbb75ad-134d-4fb1-aeeb-d7e4dbc5dee4",
        "name": "Tricep Pressdown",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "642f2500-4cfe-43b6-8aec-b39c22827a6f",
        "name": "Rope Tricep Pressdown",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "7cf20842-1a95-46b4-b0d0-cda4a01c4290",
        "name": "V-Bar Tricep Pressdown",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "8253e712-2f9c-419d-a04d-599ce0dcb281",
        "name": "Front Pushdown",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Lats",
            "Triceps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "5c7dbad5-4d11-4332-96db-fccca60bff64",
        "name": "Face Pull",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Rear Delts",
            "Rotator Cuff",
            "Traps"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "b30f3aff-bec8-46ea-8868-144b086d4825",
        "name": "Seated Row",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "5b707d22-ae6e-40a1-a389-47b51e2e38ef",
        "name": "Chest Press",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "48183ca6-926b-4ed8-af40-e14d95146914",
        "name": "Overhead Press",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts",
            "Side Delts",
            "Traps",
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "cba6054f-c298-4868-b845-5fbb9485a7c7",
        "name": "Bicep Curl",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "86411b62-dab0-4815-a329-c673316aa072",
        "name": "Tricep Extension",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "6b93675a-6d54-44b7-90c5-24382638bd0d",
        "name": "Leg Extension",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Hip Flexors",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "bilateral"
    },
    {
        "id": "75db0f8a-71ec-4ada-9137-5022fa363311",
        "name": "Leg Curl",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Biceps",
            "Calves",
            "Forearms",
            "Hamstrings"
        ],
        "movement": "Hinge",
        "split": "bilateral"
    },
    {
        "id": "1b574730-b835-47ab-94be-09a0636277c7",
        "name": "Calf Raise",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Calves",
            "Shins"
        ],
        "movement": "",
        "split": "bilateral"
    },
    {
        "id": "89ff1399-b739-4df0-8e6b-50558d1dc96f",
        "name": "Chest Fly",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "eda67d4b-78ec-4a78-a674-d5f4fa7a3989",
        "name": "Seated Row",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "b63ba90c-2289-48f1-96e5-0a9b91ec63f1",
        "name": "Pulldown",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Forearms",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "f679bfc9-934d-440b-b0e4-e07f1fc23838",
        "name": "Assisted Pull-up",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Forearms",
            "Lats",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "43da7751-39c8-4d25-9531-d9c983cd776d",
        "name": "Assisted Dip",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "4145e043-5e1d-4d56-976d-55d5b1c12500",
        "name": "Pushup",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "d7a8ba78-c614-4144-b233-940250863008",
        "name": "Pullup",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Forearms",
            "Lats",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "c64081ba-0a92-483b-8dff-faa810529332",
        "name": "Chinup",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Forearms",
            "Lats",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "e7ab7267-a70c-4dda-a838-b3108cf9c6d6",
        "name": "Dip",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "be367be0-4fcf-4854-9e51-39c4661df4a7",
        "name": "Lunge",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Calves",
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "unilateral"
    },
    {
        "id": "6d0c7a07-de8c-43f4-87f3-1573a7ca71fc",
        "name": "Squat",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Lower Back",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "bilateral"
    },
    {
        "id": "1c29d41a-3416-40e1-9bf0-25b3453f1c5e",
        "name": "Crunch",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Abdominals",
        "specificMuscles": [
            "Abdominals",
            "Glutes",
            "Hip Flexors"
        ],
        "movement": "",
        "split": "bilateral"
    },
    {
        "id": "2afd8177-e3b3-422a-899e-0653b1d2711b",
        "name": "Sit-up",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Abdominals",
        "specificMuscles": [
            "Abdominals",
            "Glutes",
            "Hip Flexors",
            "Lower Back"
        ],
        "movement": "",
        "split": "bilateral"
    },
    {
        "id": "0d62a881-a8a3-4725-80ce-792210a07842",
        "name": "Leg Raise",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Abdominals",
        "specificMuscles": [
            "Abdominals",
            "Forearms",
            "Glutes",
            "Hip Flexors"
        ],
        "movement": "",
        "split": "bilateral"
    },
    {
        "id": "f27dfc95-2bcf-4ec8-aa22-608a97d85c94",
        "name": "Dead Hang",
        "type": "duration",
        "equipment": "Bodyweight",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Forearms",
            "Lats"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "f4cfd55c-4d28-43c4-bc35-ce4297012721",
        "name": "T-bar Row",
        "type": "weight_reps",
        "equipment": "Other",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "7a6c3dea-112e-4842-817e-8178a371fd06",
        "name": "Burpees",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Whole Body",
        "specificMuscles": [
            "Glutes",
            "Lower Back",
            "Front Delts"
        ],
        "movement": "Hinge",
        "split": "bilateral"
    },
    {
        "id": "c154fd1d-a43a-4f22-b51f-7dad622e1781",
        "name": "Renegade Row",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids",
            "Triceps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "e252432d-9b31-4e81-9652-caeb7d3c2fa2",
        "name": "Calf Raise on Leg Press",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Calves",
            "Quadriceps",
            "Shins"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "987677d2-4e4b-453d-9ac6-4258e7f5b76a",
        "name": "Awkward Overhead Farmer's Walk",
        "type": "laps",
        "equipment": "Other",
        "muscleGroup": "Abdominals",
        "specificMuscles": [
            "Abdominals",
            "Front Delts"
        ],
        "movement": "",
        "split": ""
    },
    {
        "id": "648c2f95-fb67-4637-8a2e-5f3008c276a6",
        "name": "Goblet Squat",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Lats",
            "Lower Back",
            "Lower Chest",
            "Quadriceps",
            "Upper Chest"
        ],
        "movement": "Squat",
        "split": "bilateral"
    },
    {
        "id": "d7f1a422-fda9-488f-b608-30fd78b37e64",
        "name": "Lunges",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Calves",
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "unilateral"
    },
    {
        "id": "b9b6a3b5-86d4-49d6-ad7e-96eab4c49df2",
        "name": "Row",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "c8376b01-1852-492e-96b1-13baa64a576f",
        "name": "Stair Stepper",
        "type": "duration",
        "equipment": "Other",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Calves",
            "Glutes",
            "Hamstrings",
            "Hip Flexors"
        ],
        "movement": "",
        "split": ""
    },
    {
        "id": "011de4f8-30dc-42a1-8d95-619988d5aece",
        "name": "Straight Single-Leg Deadlift",
        "type": "weight_reps",
        "equipment": "Kettlebell",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Forearms",
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Lower Back",
            "Shins",
            "Traps"
        ],
        "movement": "Hinge",
        "split": "unilateral"
    },
    {
        "id": "23f00170-d589-42fc-8954-b31e54bf806b",
        "name": "Lateral Raise",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Side Delts",
            "Traps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "4146767e-1cda-4239-be51-ae76e9aec8da",
        "name": "Farmer's Walk",
        "type": "weight_distance",
        "equipment": "Dumbbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Forearms",
            "Lower Back"
        ],
        "movement": "Carry",
        "split": "bilateral"
    },
    {
        "id": "e6968c58-6ea6-465e-bab3-976b730867cf",
        "name": "Hacksquat",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Calves",
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Lower Back",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "bilateral"
    },
    {
        "id": "723dc973-b200-492d-8be4-4bf737d8f057",
        "name": "Leg Press",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Lower Back",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "bilateral"
    },
    {
        "id": "6bfc5a8f-00a6-4ce4-89c6-6d0bc1d8e45f",
        "name": "Shoulder Press",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "25363895-0871-4842-bb91-96316d8d8e1a",
        "name": "Tricep Press",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "88de1e9c-dd60-4bf4-b3ae-81d6c44f0615",
        "name": "Reverse Curl",
        "type": "weight_reps",
        "equipment": "Other",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "ed0f0fc4-d37a-400f-8cfd-9fd02b3a034d",
        "name": "Rear Delt Raise",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Lats",
            "Rear Delts",
            "Rhomboids",
            "Traps"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "7b478b7d-2b34-47f2-b949-2c5aa6463c82",
        "name": "Medial Rotation",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Rear Delts",
            "Rotator Cuff"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "3483e609-0750-4de2-ab4e-781d4a6eb9c0",
        "name": "Lateral Raise",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Side Delts",
            "Traps"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "7b55f4c5-e530-4b16-8e7a-9b1f4fa2e758",
        "name": "Standing Overhead Plate Press",
        "type": "weight_reps",
        "equipment": "Other",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts",
            "Side Delts",
            "Traps",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "c210e2b4-8bf4-4c5c-9291-a214459749a2",
        "name": "Plate Overhead Press",
        "type": "weight_reps",
        "equipment": "Other",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts",
            "Rotator Cuff",
            "Side Delts",
            "Traps",
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "e2394cbb-6dd3-45a4-8491-5517b1b91a24",
        "name": "Reverse Fly",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Rear Delts",
            "Rhomboids",
            "Traps"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "8dc8ff82-3ece-444c-aee5-725446577965",
        "name": "Shrugs",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Front Delts",
            "Rear Delts",
            "Side Delts",
            "Traps"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "c969cfd4-13b2-4b64-ac9c-ac704d1b4c0c",
        "name": "Overhead Press",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts",
            "Side Delts",
            "Traps",
            "Triceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "2ca30401-a0de-4e7b-ae3f-9e10ace4918b",
        "name": "Assisted Pull Up",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Lats",
            "Rhomboids",
            "Traps"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "fde24d8b-0623-446b-9e43-53c0d18e363e",
        "name": "Plank",
        "type": "duration",
        "equipment": "Bodyweight",
        "muscleGroup": "Abdominals",
        "specificMuscles": [
            "Abdominals"
        ],
        "movement": "",
        "split": "bilateral"
    },
    {
        "id": "a6a84ee7-52f2-4e37-938d-fd06af7e1951",
        "name": "Hanging Leg Raise",
        "type": "reps_only",
        "equipment": "Bodyweight",
        "muscleGroup": "Abdominals",
        "specificMuscles": [
            "Abdominals",
            "Forearms",
            "Hip Flexors"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "aca7dfa5-47c3-49b1-94e2-214491281689",
        "name": "Leg Press",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Lower Back",
            "Quadriceps"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "af7e5c14-2f7c-44e1-a8b9-40a75c7244cd",
        "name": "Back Calf Raises",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Calves",
            "Shins"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "acec684b-b2ff-41d7-b4f1-068f52971a4e",
        "name": "Hip Adductor",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Glutes",
            "Hip Flexors"
        ],
        "movement": "",
        "split": "bilateral"
    },
    {
        "id": "ea6cfd84-fa22-41bf-8ae5-1eb5f4ecdd2c",
        "name": "Hip Abductor",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Abdominals",
            "Glutes",
            "Hip Flexors"
        ],
        "movement": "",
        "split": "bilateral"
    },
    {
        "id": "6ea31a61-34e6-4bcb-b303-2a7caba9e5fb",
        "name": "Single-Arm Lat Pulldowns",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Forearms",
            "Lats",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "8cc1e9d4-620d-4711-aa60-6eadd219f00a",
        "name": "Upright Row",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids",
            "Side Delts",
            "Traps"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "733a780d-fd90-4026-a9c4-215cbd2efe00",
        "name": "EZ Bar Reverse Curl",
        "type": "weight_reps",
        "equipment": "Other",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "ae5f9182-7c8c-423b-bf67-595af5cf5992",
        "name": "Arnold Press",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Forearms",
            "Front Delts",
            "Side Delts",
            "Traps",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "bilateral"
    },
    {
        "id": "6afb6a92-9241-4991-a744-eae7f4fdb591",
        "name": "French Press",
        "type": "weight_reps",
        "equipment": "Other",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Side Delts",
            "Traps"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "358635e9-6333-4c69-b9d9-ca4a754b3331",
        "name": "Upright Rows",
        "type": "weight_reps",
        "equipment": "Barbell",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids",
            "Side Delts",
            "Traps"
        ],
        "movement": "Pull",
        "split": "bilateral"
    },
    {
        "id": "57ca4980-12c0-4301-820a-a8d68ae9e771",
        "name": "Incline Hammer Curls",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Arms",
        "specificMuscles": [
            "Biceps",
            "Forearms"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "5dbe4fb9-5cd3-4164-badd-456ef85420da",
        "name": "Front Raise",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "e6a41b20-1c8e-4d55-9a12-100000000001",
        "name": "Single-Leg Extension",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Hip Flexors",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "unilateral"
    },
    {
        "id": "e6a41b20-1c8e-4d55-9a12-100000000002",
        "name": "Single-Leg Curl",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Biceps",
            "Calves",
            "Forearms",
            "Hamstrings"
        ],
        "movement": "Hinge",
        "split": "unilateral"
    },
    {
        "id": "e6a41b20-1c8e-4d55-9a12-100000000003",
        "name": "Single-Leg Press",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Glutes",
            "Hamstrings",
            "Hip Flexors",
            "Lower Back",
            "Quadriceps"
        ],
        "movement": "Squat",
        "split": "unilateral"
    },
    {
        "id": "e6a41b20-1c8e-4d55-9a12-100000000004",
        "name": "Single-Leg Calf Raise",
        "type": "weight_reps",
        "equipment": "Machine",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Calves",
            "Shins"
        ],
        "movement": "",
        "split": "unilateral"
    },
    {
        "id": "e6a41b20-1c8e-4d55-9a12-100000000005",
        "name": "Single-Arm Seated Row",
        "type": "weight_reps",
        "equipment": "Cable",
        "muscleGroup": "Back",
        "specificMuscles": [
            "Biceps",
            "Lats",
            "Rear Delts",
            "Rhomboids"
        ],
        "movement": "Pull",
        "split": "unilateral"
    },
    {
        "id": "e6a41b20-1c8e-4d55-9a12-100000000006",
        "name": "Single-Arm Bench Press",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Chest",
        "specificMuscles": [
            "Front Delts",
            "Lower Chest",
            "Triceps",
            "Upper Chest"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "e6a41b20-1c8e-4d55-9a12-100000000007",
        "name": "Single-Arm Overhead Press",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Shoulders",
        "specificMuscles": [
            "Front Delts",
            "Side Delts",
            "Traps",
            "Triceps"
        ],
        "movement": "Push",
        "split": "unilateral"
    },
    {
        "id": "e6a41b20-1c8e-4d55-9a12-100000000008",
        "name": "Single-Leg RDL",
        "type": "weight_reps",
        "equipment": "Dumbbell",
        "muscleGroup": "Legs",
        "specificMuscles": [
            "Forearms",
            "Glutes",
            "Hamstrings",
            "Lower Back",
            "Traps"
        ],
        "movement": "Hinge",
        "split": "unilateral"
    }
],
    routines: [],
    workouts: [], // Logs
    bodyMetrics: [], // Bodyweight and InBody scans
    userSettings: {
        starredPBs: []
    }
};

function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

class DataStore {
    constructor() {
        this.data = this.load();
        
        // Automatically ensure latest exercise library taxonomy is applied
        if (this.data.exercises && this.data.exercises.length > 0) {
            this.importExerciseLibrary({ silent: true, updateTaxonomy: true });
        }
    }

    load() {
        const json = localStorage.getItem(STORE_KEY);
        let loaded;
        if (!json) {
            loaded = this.seed();
        } else {
            try {
                loaded = JSON.parse(json);
            } catch (e) {
                console.error('Data corruption', e);
                loaded = this.seed();
            }
        }

        // Ensure userSettings exists
        if (!loaded.userSettings) loaded.userSettings = {};
        if (!loaded.userSettings.starredPBs) loaded.userSettings.starredPBs = [];
        if (!loaded.userSettings.pbAliases) loaded.userSettings.pbAliases = {};
        if (loaded.userSettings.defaultRestSeconds === undefined) loaded.userSettings.defaultRestSeconds = 90;

        // Automatic Taxonomy Migration for exercises
        if (loaded.exercises && Array.isArray(loaded.exercises)) {
            let changed = false;
            loaded.exercises.forEach(ex => {
                if (!ex.muscleGroup && ex.primaryBodyPart) {
                    ex.muscleGroup = ex.primaryBodyPart;
                    changed = true;
                }
                if (!ex.specificMuscles && ex.secondaryBodyParts) {
                    ex.specificMuscles = ex.secondaryBodyParts;
                    changed = true;
                }
                // Keep backward-compatible fields synced
                if (ex.muscleGroup && !ex.primaryBodyPart) {
                    ex.primaryBodyPart = ex.muscleGroup;
                }
                if (ex.specificMuscles && !ex.secondaryBodyParts) {
                    ex.secondaryBodyParts = ex.specificMuscles;
                }
            });
            if (changed) {
                this.save(loaded);
            }
        }

        return loaded;
    }

    seed() {
        this.save(INITIAL_DATA);
        return INITIAL_DATA;
    }

    save(data) {
        // Deep copy locally to update state
        this.data = data || this.data;
        localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
    }

    // --- Helpers ---

    getExercises() {
        return [...this.data.exercises].sort((a, b) => {
            const nameA = this.getExerciseDisplayName(a).toLowerCase();
            const nameB = this.getExerciseDisplayName(b).toLowerCase();
            return nameA.localeCompare(nameB);
        });
    }

    getExerciseDisplayName(ex) {
        if (!ex) return '';
        const parts = [];
        
        // Equipment (exclude 'other' and 'none')
        if (ex.equipment && ex.equipment !== 'other' && ex.equipment !== 'none' && ex.equipment !== 'Other') {
            // Capitalize first letter
            const eq = ex.equipment.charAt(0).toUpperCase() + ex.equipment.slice(1);
            parts.push(eq);
        }
        
        // Base Name
        parts.push(ex.name);
        
        let displayName = parts.join(' ');
        
        // Split (exclude null/undefined)
        if (ex.split && ex.split !== 'none') {
            displayName += ` (${ex.split})`;
        }
        
        return displayName;
    }

    getExerciseShortName(ex) {
        if (!ex) return '';
        const parts = [];
        if (ex.equipment && ex.equipment !== 'other' && ex.equipment !== 'none' && ex.equipment !== 'Other') {
            const eq = ex.equipment.charAt(0).toUpperCase() + ex.equipment.slice(1);
            parts.push(eq);
        }
        parts.push(ex.name);
        let shortName = parts.join(' ');
        if (ex.split && ex.split !== 'none' && ex.split.toLowerCase() !== 'bilateral') {
            const alreadySingle = /\bsingle[\s-]?(arm|leg)\b/i.test(ex.name || '');
            if (!(ex.split.toLowerCase() === 'unilateral' && alreadySingle)) {
                shortName += ` (${ex.split})`;
            }
        }
        return shortName;
    }

    addExercise(exercise) {
        exercise.id = exercise.id || generateUUID();
        // Ensure new fields exist
        exercise.primaryBodyPart = exercise.primaryBodyPart || '';
        exercise.secondaryBodyParts = exercise.secondaryBodyParts || [];
        exercise.movement = exercise.movement || '';
        exercise.split = exercise.split || '';
        
        this.data.exercises.push(exercise);
        this.save();
        return exercise;
    }

    deleteExercise(id) {
        this.data.exercises = this.data.exercises.filter(ex => ex.id !== id);
        this.save();
    }

    updateExercise(id, updatedData) {
        const index = this.data.exercises.findIndex(ex => ex.id === id);
        if (index !== -1) {
            this.data.exercises[index] = { ...this.data.exercises[index], ...updatedData };
            this.save();
        }
    }


    getRoutines() { return this.data.routines; }

    addRoutine(routine) {
        routine.id = routine.id || generateUUID();
        this.data.routines.push(routine);
        this.save();
    }

    deleteRoutine(id) {
        this.data.routines = this.data.routines.filter(r => r.id !== id);
        this.save();
    }


    addWorkoutToRoutine(routineId, workout) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (routine) {
            workout.id = workout.id || generateUUID();
            workout.exercises = workout.exercises || [];
            workout.notes = workout.notes || '';
            routine.workouts.push(workout);
            this.save();
            return workout;
        }
        return null;
    }

    deleteWorkout(routineId, workoutId) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (routine) {
            routine.workouts = routine.workouts.filter(w => w.id !== workoutId);
            this.save();
        }
    }

    updateWorkoutNotes(routineId, workoutId, notes) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (routine) {
            const workout = routine.workouts.find(w => w.id === workoutId);
            if (workout) {
                workout.notes = notes;
                this.save();
            }
        }
    }


    addExerciseToWorkout(routineId, workoutId, exerciseId) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (routine) {
            const workout = routine.workouts.find(w => w.id === workoutId);
            if (workout) {
                workout.exercises = workout.exercises || [];
                workout.exercises.push({ id: exerciseId, targetSets: 3 });
                this.save();
            }
        }
    }

    removeExerciseFromWorkout(routineId, workoutId, exerciseIndex) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (routine) {
            const workout = routine.workouts.find(w => w.id === workoutId);
            if (workout && exerciseIndex >= 0 && exerciseIndex < workout.exercises.length) {
                workout.exercises.splice(exerciseIndex, 1);
                this.save();
            }
        }
    }

    getDefaultRoutine() {
        if (!this.data.defaultRoutineId) return null;
        return this.data.routines.find(r => r.id === this.data.defaultRoutineId) || null;
    }

    setDefaultRoutine(routineId) {
        this.data.defaultRoutineId = routineId;
        this.save();
    }

    reorderExercisesInWorkout(routineId, workoutId, fromIndex, toIndex) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (routine) {
            const workout = routine.workouts.find(w => w.id === workoutId);
            if (workout && fromIndex !== toIndex) {
                const element = workout.exercises.splice(fromIndex, 1)[0];
                workout.exercises.splice(toIndex, 0, element);
                this.save();
            }
        }
    }



    updateExerciseTargetSets(routineId, workoutId, exerciseIndex, delta) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (routine) {
            const workout = routine.workouts.find(w => w.id === workoutId);
            if (workout && exerciseIndex >= 0 && exerciseIndex < workout.exercises.length) {
                let ex = workout.exercises[exerciseIndex];
                if (typeof ex === 'string') {
                    ex = { id: ex, targetSets: 3 };
                }
                let current = parseInt(ex.targetSets, 10);
                if (isNaN(current)) current = 3;

                ex.targetSets = Math.max(1, current + parseInt(delta, 10));
                workout.exercises[exerciseIndex] = ex;
                this.save();
            }
        }
    }

    updateWorkoutExerciseMeta(routineId, workoutId, exerciseIndex, updates) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (!routine) return;
        const workout = routine.workouts.find(w => w.id === workoutId);
        if (!workout || exerciseIndex < 0 || exerciseIndex >= workout.exercises.length) return;
        let ex = workout.exercises[exerciseIndex];
        if (typeof ex === 'string') {
            ex = { id: ex, targetSets: 3 };
        }
        Object.entries(updates).forEach(([k, v]) => {
            if (v === undefined || v === null || v === '') {
                delete ex[k];
            } else {
                ex[k] = v;
            }
        });
        workout.exercises[exerciseIndex] = ex;
        this.save();
    }

    setWorkoutExercises(routineId, workoutId, exercises) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (!routine) return;
        const workout = routine.workouts.find(w => w.id === workoutId);
        if (!workout) return;
        workout.exercises = exercises;
        this.save();
    }

    renameRoutine(routineId, newName) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (routine && newName) {
            routine.name = newName;
            this.save();
        }
    }

    duplicateRoutine(routineId) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (!routine) return null;
        const copy = JSON.parse(JSON.stringify(routine));
        copy.id = generateUUID();
        copy.name = `${routine.name} (Copy)`;
        copy.workouts = (copy.workouts || []).map(w => ({
            ...w,
            id: generateUUID()
        }));
        this.data.routines.push(copy);
        this.save();
        return copy;
    }

    renameWorkout(routineId, workoutId, newName) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (!routine) return;
        const workout = routine.workouts.find(w => w.id === workoutId);
        if (workout && newName) {
            workout.name = newName;
            this.save();
        }
    }

    duplicateWorkout(routineId, workoutId) {
        const routine = this.data.routines.find(r => r.id === routineId);
        if (!routine) return null;
        const idx = routine.workouts.findIndex(w => w.id === workoutId);
        if (idx === -1) return null;
        const copy = JSON.parse(JSON.stringify(routine.workouts[idx]));
        copy.id = generateUUID();
        copy.name = `${routine.workouts[idx].name} (Copy)`;
        routine.workouts.splice(idx + 1, 0, copy);
        this.save();
        return copy;
    }

    // --- Logging ---

    saveWorkoutLog(log) {
        const cleanedExercises = (log.exercises || []).map(ex => {
            const completedSets = (ex.sets || [])
                .filter(s => s && s.completed)
                .map(s => {
                    const cleanSet = { ...s, completed: true };
                    delete cleanSet.placeholderWeight;
                    delete cleanSet.placeholderReps;
                    delete cleanSet.placeholderDistance;
                    return cleanSet;
                });
            return {
                ...ex,
                sets: completedSets
            };
        }).filter(ex => ex.sets.length > 0);

        const toSave = {
            ...log,
            id: log.id || generateUUID(),
            end_time: log.end_time || new Date().toISOString(),
            exercises: cleanedExercises
        };
        delete toSave.restEndsAt;
        delete toSave.restDuration;

        this.data.workouts.push(toSave);
        this.save();
        return toSave;
    }

    updateWorkoutLog(updatedLog) {
        const idx = this.data.workouts.findIndex(l => l.id === updatedLog.id);
        if (idx !== -1) {
            this.data.workouts[idx] = updatedLog;
            this.save();
        }
    }

    deleteWorkoutLog(logId) {
        const idx = this.data.workouts.findIndex(l => l.id === logId);
        if (idx !== -1) {
            this.data.workouts.splice(idx, 1);
            this.save();
        }
    }

    // --- Body Metrics ---

    saveBodyMetric(metric) {
        metric.id = metric.id || generateUUID();

        // If a date is provided (e.g. YYYY-MM-DD), derive timestamp from it at local noon
        if (metric.date) {
            const parts = metric.date.split('-');
            if (parts.length === 3) {
                const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
                metric.timestamp = d.toISOString();
            }
        }
        metric.timestamp = metric.timestamp || new Date().toISOString();

        // Calculate InBody ratios
        if (metric.type === 'inbody') {
            const calcRatio = (lean, fat) => {
                const l = parseFloat(lean);
                const f = parseFloat(fat);
                if (isNaN(l) || isNaN(f) || f <= 0) return null;
                return Math.round((l / f) * 100) / 100;
            };

            metric.right_arm_muscle_fat_ratio = calcRatio(metric.right_arm_lean_mass, metric.right_arm_fat_mass);
            metric.left_arm_muscle_fat_ratio = calcRatio(metric.left_arm_lean_mass, metric.left_arm_fat_mass);
            metric.trunk_muscle_fat_ratio = calcRatio(metric.trunk_lean_mass, metric.trunk_fat_mass);
            metric.right_leg_muscle_fat_ratio = calcRatio(metric.right_leg_lean_mass, metric.right_leg_fat_mass);
            metric.left_leg_muscle_fat_ratio = calcRatio(metric.left_leg_lean_mass, metric.left_leg_fat_mass);
            metric.lean_body_mass_body_fat_ratio = calcRatio(metric.lean_body_mass, metric.body_fat_mass);
        }

        // Canonical dual storage for manual measurements
        if (metric.type === 'manual_measurements') {
            const fields = [
                'waist', 'hip', 'chest', 'neck', 'shoulder',
                'left_thigh', 'right_thigh', 'right_calf', 'left_calf',
                'right_bicep', 'left_bicep', 'left_forearm', 'right_forearm'
            ];
            fields.forEach(f => {
                if (metric[f + '_val'] !== undefined && metric[f + '_val'] !== null && metric[f + '_val'] !== '') {
                    const rawVal = parseFloat(metric[f + '_val']);
                    if (!isNaN(rawVal)) {
                        const unit = metric[f + '_unit'] || 'in';
                        if (unit === 'cm') {
                            metric[f + '_cm'] = rawVal;
                            metric[f + '_in'] = Math.round((rawVal / 2.54) * 10) / 10;
                        } else {
                            metric[f + '_in'] = rawVal;
                            metric[f + '_cm'] = Math.round((rawVal * 2.54) * 10) / 10;
                        }
                    }
                }
            });
        }

        this.data.bodyMetrics = this.data.bodyMetrics || [];
        const existingIdx = this.data.bodyMetrics.findIndex(m => m.id === metric.id);
        if (existingIdx !== -1) {
            this.data.bodyMetrics[existingIdx] = metric;
        } else {
            this.data.bodyMetrics.push(metric);
        }
        this.save();
    }

    getBodyMetrics() {
        return this.data.bodyMetrics || [];
    }

    getLatestBodyweight() {
        const entry = this.getLatestBodyweightEntry();
        return entry ? entry.weight : 0;
    }

    getLatestBodyweightEntry() {
        const metrics = this.getBodyMetrics().filter(m => (m.type === 'bodyweight' || m.type === 'inbody') && parseFloat(m.weight) > 0);
        if (metrics.length === 0) return null;
        const sorted = [...metrics].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        return {
            weight: parseFloat(sorted[0].weight) || 0,
            timestamp: sorted[0].timestamp,
            date: sorted[0].date,
            type: sorted[0].type
        };
    }

    deleteBodyMetric(id) {
        if (!this.data.bodyMetrics) return;
        const idx = this.data.bodyMetrics.findIndex(m => m.id === id);
        if (idx !== -1) {
            this.data.bodyMetrics.splice(idx, 1);
            this.save();
        }
    }

    getDefaultBodyStatsChartsConfig() {
        return [
            { id: 'weight_trend', name: 'Weight Trend', visible: true },
            { id: 'progress_since_last_scan', name: 'Progress Since Last InBody Scan', visible: true },
            { id: 'historical_inbody_progress', name: 'Historical InBody Progress', visible: true },
            { id: 'lbm_bfm_ratio', name: 'Lean Body Mass / Body Fat Mass Ratio', visible: true },
            { id: 'total_body_muscle_trends', name: 'Total Body Muscle Trends', visible: true },
            { id: 'total_body_composition_trends', name: 'Total Body Composition Trends', visible: true },
            { id: 'segmental_composition', name: 'Segmental Body Mass Composition', visible: true },
            { id: 'body_measurement_trends', name: 'Body Measurement Trends', visible: true }
        ];
    }

    getBodyStatsChartConfig() {
        if (!this.data.userSettings) this.data.userSettings = {};
        const saved = this.data.userSettings.bodyStatsCharts;
        const defaults = this.getDefaultBodyStatsChartsConfig();
        if (!Array.isArray(saved) || saved.length === 0) {
            return defaults;
        }

        // Merge in any missing default charts
        const result = [...saved];
        defaults.forEach(def => {
            if (!result.some(c => c.id === def.id)) {
                result.push(def);
            }
        });
        return result;
    }

    saveBodyStatsChartConfig(config) {
        if (!this.data.userSettings) this.data.userSettings = {};
        this.data.userSettings.bodyStatsCharts = config;
        this.save();
    }

    getLastLogForExercise(exerciseId) {
        const hasSetData = (s) => {
            if (!s || !s.completed) return false;
            const hasVal = (v) => v !== undefined && v !== null && String(v).trim() !== '';
            return hasVal(s.weight) || hasVal(s.reps) || hasVal(s.duration) || hasVal(s.laps) || hasVal(s.distance);
        };

        let bestMatch = null;
        let bestTime = -Infinity;

        for (let i = 0; i < (this.data.workouts || []).length; i++) {
            const log = this.data.workouts[i];
            if (!log || !Array.isArray(log.exercises)) continue;
            const exerciseLog = log.exercises.find(e => e.exercise_id === exerciseId);
            if (!exerciseLog || !Array.isArray(exerciseLog.sets)) continue;

            const completedSets = exerciseLog.sets.filter(hasSetData);
            if (completedSets.length === 0) continue;

            const logTime = new Date(log.end_time || log.start_time || 0).getTime();
            const effectiveTime = Number.isFinite(logTime) ? logTime : i;
            if (effectiveTime >= bestTime) {
                bestTime = effectiveTime;
                bestMatch = {
                    ...exerciseLog,
                    sets: completedSets
                };
            }
        }
        return bestMatch;
    }

    getLogs() {
        return this.data.workouts;
    }

    // --- Backup/Restore ---

    exportJSON(options = {}) {
        // Full backup
        const exportData = {
            type: 'ironlog_full_v1',
            payload: { ...this.data }
        };
        return JSON.stringify(exportData, null, 2);
    }

    exportDomain(domain) {
        if (!this.data[domain]) return null;
        
        const payload = {};
        payload[domain] = this.data[domain];
        
        const packageData = {
            type: `ironlog_domain_${domain}_v1`,
            payload: payload
        };
        
        return JSON.stringify(packageData, null, 2);
    }

    exportRoutineJSON(routineId) {
        const routine = (this.data.routines || []).find(r => r.id === routineId);
        if (!routine) return null;
        const referencedIds = new Set();
        (routine.workouts || []).forEach(w => {
            (w.exercises || []).forEach(e => {
                const exId = typeof e === 'string' ? e : e.id;
                if (exId) referencedIds.add(exId);
            });
        });
        const exercises = (this.data.exercises || []).filter(ex => referencedIds.has(ex.id));
        return JSON.stringify({
            type: 'ironlog_routine_v1',
            payload: {
                routine: JSON.parse(JSON.stringify(routine)),
                exercises: JSON.parse(JSON.stringify(exercises))
            }
        }, null, 2);
    }

    getBackupSummary(jsonString) {
        try {
            const data = typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString;
            const payload = data.payload || data;
            
            return {
                type: data.type || 'legacy_full',
                counts: {
                    exercises: (payload.exercises || []).length,
                    routines: (payload.routines || []).length,
                    workouts: (payload.workouts || []).length,
                    bodyMetrics: (payload.bodyMetrics || []).length
                },
                rawData: payload
            };
        } catch (e) {
            return null;
        }
    }

    importJSON(jsonString) {
        try {
            const packageData = typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString;
            
            // 1. Handle Routine Packages
            if (packageData.type === 'ironlog_routine_v1') {
                return this.importRoutine(packageData);
            }

            // 2. Handle Domain-Specific Packages
            if (packageData.type && packageData.type.startsWith('ironlog_domain_')) {
                const domain = packageData.type.split('_')[2];
                return this.mergeDomainData(domain, packageData.payload[domain]);
            }

            // 3. Handle Full Backups (v1 or legacy)
            if (packageData.type === 'ironlog_full_v1' || (!packageData.type && packageData.exercises)) {
                const payload = packageData.payload || packageData;
                const mergedSettings = {
                    ...(this.data.userSettings || {}),
                    ...(payload.userSettings || {})
                };
                if (!mergedSettings.starredPBs) mergedSettings.starredPBs = [];
                if (!mergedSettings.pbAliases) mergedSettings.pbAliases = {};
                if (mergedSettings.defaultRestSeconds === undefined) mergedSettings.defaultRestSeconds = 90;

                this.data = {
                    exercises: payload.exercises || this.data.exercises || [],
                    routines: payload.routines || this.data.routines || [],
                    workouts: payload.workouts || this.data.workouts || [],
                    bodyMetrics: payload.bodyMetrics || this.data.bodyMetrics || [],
                    defaultRoutineId: payload.defaultRoutineId !== undefined ? payload.defaultRoutineId : null,
                    userSettings: mergedSettings
                };
                this.save();
                return { success: true, type: 'full' };
            }

            return { success: false, error: 'Unrecognized file format' };
        } catch (e) {
            console.error(e);
            return { success: false, error: 'Failed to parse file' };
        }
    }

    buildExerciseImportMap(incomingExercises) {
        const idMap = {};
        if (!Array.isArray(incomingExercises)) return idMap;
        incomingExercises.forEach(newEx => {
            if (!newEx || !newEx.id) return;
            const exactId = this.data.exercises.find(ex => ex.id === newEx.id);
            if (exactId) {
                idMap[newEx.id] = exactId.id;
                return;
            }
            const newName = (newEx.name || '').toLowerCase();
            const newEq = (newEx.equipment || '').toLowerCase();
            const newSplit = (newEx.split || '').toLowerCase();
            const match = this.data.exercises.find(ex => {
                const sameName = (ex.name || '').toLowerCase() === newName;
                const sameEq = (ex.equipment || '').toLowerCase() === newEq;
                if (!sameName || !sameEq) return false;
                const exSplit = (ex.split || '').toLowerCase();
                if (newSplit && exSplit) return newSplit === exSplit;
                return true;
            });
            if (match) {
                idMap[newEx.id] = match.id;
            }
        });
        return idMap;
    }

    _areRoutinesEquivalent(a, b) {
        const normWorkouts = (ws) => (ws || []).map(w => ({
            id: w.id || '',
            name: (w.name || '').trim(),
            notes: (w.notes || '').trim(),
            exercises: (w.exercises || []).map(e => typeof e === 'string' ? { id: e, targetSets: 3 } : {
                id: e.id,
                targetSets: e.targetSets || 3,
                note: e.note || '',
                supersetGroup: e.supersetGroup || '',
                restSeconds: e.restSeconds ?? null
            })
        }));
        return JSON.stringify(normWorkouts(a.workouts)) === JSON.stringify(normWorkouts(b.workouts)) &&
               (a.name || '').trim().toLowerCase() === (b.name || '').trim().toLowerCase();
    }

    mergeDomainData(domain, data, externalIdMap = null) {
        if (!data || !Array.isArray(data)) return { success: false, error: 'Invalid domain data' };

        if (!this.data.userSettings) this.data.userSettings = {};
        if (!this.data.userSettings.importExerciseIdMap) this.data.userSettings.importExerciseIdMap = {};
        const persistedMap = this.data.userSettings.importExerciseIdMap;
        const idMap = externalIdMap || persistedMap;

        let addedCount = 0;
        let skippedCount = 0;

        switch (domain) {
            case 'exercises':
                data.forEach(newEx => {
                    if (!newEx) return;
                    const byId = newEx.id ? this.data.exercises.find(ex => ex.id === newEx.id) : null;
                    if (byId) {
                        idMap[newEx.id] = byId.id;
                        persistedMap[newEx.id] = byId.id;
                        skippedCount++;
                        return;
                    }
                    const newName = (newEx.name || '').toLowerCase();
                    const newEq = (newEx.equipment || '').toLowerCase();
                    const newSplit = (newEx.split || '').toLowerCase();
                    const byNameEq = this.data.exercises.find(ex => {
                        const sameName = (ex.name || '').toLowerCase() === newName;
                        const sameEq = (ex.equipment || '').toLowerCase() === newEq;
                        if (!sameName || !sameEq) return false;
                        const exSplit = (ex.split || '').toLowerCase();
                        if (newSplit && exSplit) return newSplit === exSplit;
                        return true;
                    });
                    if (byNameEq) {
                        if (newEx.id) {
                            idMap[newEx.id] = byNameEq.id;
                            persistedMap[newEx.id] = byNameEq.id;
                        }
                        skippedCount++;
                    } else {
                        const keepId = newEx.id || generateUUID();
                        this.data.exercises.push({ ...newEx, id: keepId });
                        if (newEx.id) {
                            idMap[newEx.id] = keepId;
                            persistedMap[newEx.id] = keepId;
                        }
                        addedCount++;
                    }
                });
                break;

            case 'routines':
                data.forEach(newRoutine => {
                    if (!newRoutine) return;
                    const cloned = JSON.parse(JSON.stringify(newRoutine));
                    cloned.workouts = (cloned.workouts || []).map(w => ({
                        ...w,
                        id: w.id || generateUUID(),
                        exercises: (w.exercises || []).map(e => {
                            if (typeof e === 'string') {
                                return { id: idMap[e] || e, targetSets: 3 };
                            }
                            return { ...e, id: idMap[e.id] || e.id };
                        })
                    }));

                    const existingById = cloned.id ? this.data.routines.find(r => r.id === cloned.id) : null;
                    if (existingById) {
                        if (this._areRoutinesEquivalent(existingById, cloned)) {
                            skippedCount++;
                            return;
                        }
                        // Same ID but modified content -> import as copy with new IDs
                        const copyRoutine = {
                            ...cloned,
                            id: generateUUID(),
                            name: `${cloned.name} (Imported)`,
                            workouts: cloned.workouts.map(w => ({ ...w, id: generateUUID() }))
                        };
                        this.data.routines.push(copyRoutine);
                        addedCount++;
                        return;
                    }

                    // No ID match; also check if legacy routine without ID is identical
                    const existingByName = this.data.routines.find(r => (r.name || '').toLowerCase() === (cloned.name || '').toLowerCase());
                    if (!cloned.id && existingByName && this._areRoutinesEquivalent(existingByName, cloned)) {
                        skippedCount++;
                        return;
                    }

                    const routineToSave = {
                        ...cloned,
                        id: cloned.id || generateUUID()
                    };
                    if (existingByName) {
                        routineToSave.name += ' (Imported)';
                    }
                    this.data.routines.push(routineToSave);
                    addedCount++;
                });
                break;

            case 'workouts':
            case 'bodyMetrics':
                data.forEach(newItem => {
                    if (!newItem) return;
                    const exists = this.data[domain].some(item => {
                        const sameId = Boolean(item.id && newItem.id && item.id === newItem.id);
                        const itemDate = item.date || item.start_time || item.timestamp;
                        const newItemDate = newItem.date || newItem.start_time || newItem.timestamp;
                        const sameTime = Boolean(itemDate && newItemDate && new Date(itemDate).getTime() === new Date(newItemDate).getTime());
                        const sameName = (item.name === newItem.name);
                        return sameId || (sameTime && sameName);
                    });

                    if (!exists) {
                        const clonedItem = JSON.parse(JSON.stringify(newItem));
                        if (domain === 'workouts' && Array.isArray(clonedItem.exercises)) {
                            clonedItem.exercises = clonedItem.exercises.map(ex => {
                                const origId = ex.exercise_id || ex.id;
                                const mappedId = origId ? (idMap[origId] || origId) : origId;
                                const updated = { ...ex };
                                if (ex.exercise_id || mappedId) updated.exercise_id = mappedId;
                                return updated;
                            });
                        }
                        this.data[domain].push(clonedItem);
                        addedCount++;
                    } else {
                        skippedCount++;
                    }
                });
                this.data[domain].sort((a, b) => {
                    const dateA = a.date || a.start_time || a.timestamp;
                    const dateB = b.date || b.start_time || b.timestamp;
                    return new Date(dateB) - new Date(dateA);
                });
                break;

            default:
                return { success: false, error: 'Unknown domain' };
        }

        this.save();
        return { success: true, type: 'domain', domain, addedCount, skippedCount, idMap };
    }

    importRoutine(packageData) {
        try {
            const { routine, exercises } = packageData.payload;
            const currentExercises = this.data.exercises || [];
            const idMap = {};

            // Merge Exercises first
            exercises.forEach(sharedEx => {
                let localEx = currentExercises.find(ex => 
                    ex.name.toLowerCase() === sharedEx.name.toLowerCase() && 
                    ex.equipment.toLowerCase() === sharedEx.equipment.toLowerCase()
                );
                if (localEx) {
                    idMap[sharedEx.id] = localEx.id;
                } else {
                    const keepId = (sharedEx.id && !currentExercises.some(e => e.id === sharedEx.id)) ? sharedEx.id : generateUUID();
                    const newEx = { ...sharedEx, id: keepId };
                    currentExercises.push(newEx);
                    idMap[sharedEx.id] = newEx.id;
                }
            });
            this.data.exercises = currentExercises;

            // Prepare Routine
            const newRoutine = { ...routine, id: generateUUID() };
            const nameExists = this.data.routines.some(r => r.name === newRoutine.name);
            if (nameExists) newRoutine.name += ' (Shared)';

            newRoutine.workouts.forEach(w => {
                w.id = generateUUID();
                w.exercises.forEach(e => {
                    if (idMap[e.id]) e.id = idMap[e.id];
                });
            });

            this.data.routines.push(newRoutine);
            this.save();
            return { success: true, type: 'routine', routineName: newRoutine.name };
        } catch (e) {
            console.error(e);
            return { success: false, error: 'Failed to parse routine package' };
        }
    }

    saveActiveSession(logData) {
        try {
            localStorage.setItem('ironlog_active_session', JSON.stringify(logData));
        } catch (e) {
            console.error('Failed to save active session', e);
        }
    }

    getActiveSession() {
        try {
            const data = localStorage.getItem('ironlog_active_session');
            return data ? JSON.parse(data) : null;
        } catch (e) {
            return null;
        }
    }

    clearActiveSession() {
        localStorage.removeItem('ironlog_active_session');
    }

    // --- Exercise Library Import & Migration ---

    importExerciseLibrary(options = {}) {
        const defaults = INITIAL_DATA.exercises;
        if (!this.data.exercises) this.data.exercises = [];
        
        let addedCount = 0;
        let updatedCount = 0;
        
        defaults.forEach(defaultEx => {
            const existingIdx = this.data.exercises.findIndex(e => 
                (e.id && e.id === defaultEx.id) ||
                (e.name.toLowerCase() === defaultEx.name.toLowerCase() && 
                 (e.equipment || '').toLowerCase() === (defaultEx.equipment || '').toLowerCase() &&
                 (e.split || '').toLowerCase() === (defaultEx.split || '').toLowerCase())
            );
            
            if (existingIdx === -1) {
                this.data.exercises.push({ ...defaultEx });
                addedCount++;
            } else if (options.updateTaxonomy || options.forceUpdate) {
                const ex = this.data.exercises[existingIdx];
                ex.muscleGroup = defaultEx.muscleGroup;
                ex.specificMuscles = defaultEx.specificMuscles;
                ex.primaryBodyPart = defaultEx.muscleGroup;
                ex.secondaryBodyParts = defaultEx.specificMuscles;
                if (defaultEx.equipment) ex.equipment = defaultEx.equipment;
                updatedCount++;
            }
        });
        
        this.save();
        return { addedCount, updatedCount, total: this.data.exercises.length };
    }

    // --- Reps Parsing (Bilateral & Unilateral) ---

    parseReps(repsValue, isUnilateral = false) {
        if (repsValue === null || repsValue === undefined || repsValue === '') {
            return { volumeReps: 0, oneRMReps: 0, isAsymmetric: false, raw: '' };
        }

        const s = String(repsValue).trim();

        if (isUnilateral) {
            if (s.includes('/')) {
                const parts = s.split('/').map(p => parseFloat(p.trim()));
                const r1 = parts[0];
                const r2 = parts[1];

                if (!isNaN(r1) && !isNaN(r2)) {
                    return {
                        volumeReps: r1 + r2,
                        oneRMReps: Math.min(r1, r2),
                        isAsymmetric: r1 !== r2,
                        repsL: r1,
                        repsR: r2,
                        raw: s
                    };
                } else if (!isNaN(r1)) {
                    return {
                        volumeReps: r1 * 2,
                        oneRMReps: r1,
                        isAsymmetric: false,
                        repsL: r1,
                        repsR: r1,
                        raw: s
                    };
                }
            }

            const r = parseFloat(s);
            if (isNaN(r) || r < 0) {
                return { volumeReps: 0, oneRMReps: 0, isAsymmetric: false, raw: s };
            }
            return {
                volumeReps: r * 2,
                oneRMReps: r,
                isAsymmetric: false,
                repsL: r,
                repsR: r,
                raw: s
            };
        }

        // Bilateral
        const r = parseFloat(s);
        if (isNaN(r) || r < 0) {
            return { volumeReps: 0, oneRMReps: 0, isAsymmetric: false, raw: s };
        }
        return {
            volumeReps: r,
            oneRMReps: r,
            isAsymmetric: false,
            raw: s
        };
    }

    compute1RM(weight, reps) {
        const w = parseFloat(weight);
        const r = parseInt(reps, 10);
        if (isNaN(w) || isNaN(r) || w <= 0 || r <= 0 || r > 19) {
            return null;
        }
        if (r === 1) {
            return w;
        }
        if (r >= 1 && r <= 10) {
            // Epley formula: 1RM = Weight * (1 + Reps / 30)
            return w * (1 + (r / 30));
        }
        if (r >= 11 && r <= 19) {
            // Brzycki formula: 1RM = Weight * 36 / (37 - Reps)
            return w * (36 / (37 - r));
        }
        return null;
    }

    resolvePersonalBestAlias(rawKey, rawName) {
        const aliases = (this.data.userSettings && this.data.userSettings.pbAliases) || {};
        let current = rawKey;
        let visited = new Set();
        while (current && !visited.has(current)) {
            visited.add(current);
            const next = aliases[current] || (rawName && current === rawKey ? (aliases[rawName] || aliases[rawName.toLowerCase()]) : null);
            if (!next) break;
            current = next;
        }
        return current;
    }

    setPersonalBestAlias(fromKey, toKey) {
        if (!fromKey || !toKey || fromKey === toKey) return;
        if (!this.data.userSettings) this.data.userSettings = {};
        if (!this.data.userSettings.pbAliases) this.data.userSettings.pbAliases = {};
        this.data.userSettings.pbAliases[fromKey] = toKey;
        this.save();
    }

    removePersonalBestAliasesFor(targetKey) {
        if (!this.data.userSettings || !this.data.userSettings.pbAliases) return;
        Object.keys(this.data.userSettings.pbAliases).forEach(k => {
            if (this.data.userSettings.pbAliases[k] === targetKey || k === targetKey) {
                delete this.data.userSettings.pbAliases[k];
            }
        });
        this.save();
    }

    getPersonalBests() {
        const workouts = this.data.workouts || [];
        const exercisesMap = {}; // key: resolved exercise_id or name
        const now = Date.now();
        const cutoff120Days = now - (120 * 24 * 60 * 60 * 1000);
        const pbResets = (this.data.userSettings && this.data.userSettings.pbResets) || {};
        const pbAliases = (this.data.userSettings && this.data.userSettings.pbAliases) || {};

        const libExercises = this.getExercises();
        const libMap = {};
        libExercises.forEach(e => {
            libMap[e.id] = e;
        });

        const stripBilateral = (name) => String(name || '').replace(/\s*\(bilateral\)/ig, '').trim();

        workouts.forEach((workout, workoutIdx) => {
            const workoutDate = new Date(workout.end_time || workout.start_time || now).getTime();
            const isWithin120 = workoutDate >= cutoff120Days;
            const sessionBestMap = {}; // key -> { orm, reps, setDisplay }

            (workout.exercises || []).forEach(ex => {
                const rawId = ex.exercise_id || ex.id;
                const rawName = ex.name || 'Unknown Exercise';
                const rawKey = rawId || rawName;
                const resolvedKey = this.resolvePersonalBestAlias(rawKey, rawName);

                const libDef = libMap[resolvedKey] || libMap[rawId];
                const fullDisplayName = libDef ? this.getExerciseDisplayName(libDef) : rawName;
                const shortName = libDef ? this.getExerciseShortName(libDef) : stripBilateral(rawName);
                const exId = libDef ? libDef.id : (resolvedKey || rawId);
                const exType = libDef ? libDef.type : 'weight_reps';
                const isUnilateral = (libDef && libDef.split === 'unilateral') || /unilateral/i.test(fullDisplayName);

                const resetTime = pbResets[resolvedKey] || pbResets[exId] ||
                    (fullDisplayName ? pbResets[fullDisplayName.toLowerCase()] : null) ||
                    (shortName ? pbResets[shortName.toLowerCase()] : null);
                if (resetTime && workoutDate <= resetTime) {
                    return;
                }

                if (exType !== 'weight_reps' && exType !== 'reps_only') return;

                const key = resolvedKey || exId || shortName;
                if (!exercisesMap[key]) {
                    exercisesMap[key] = {
                        key: key,
                        exerciseId: exId || key,
                        exerciseName: shortName,
                        fullDisplayName: fullDisplayName,
                        type: exType,
                        isUnilateral: isUnilateral,
                        peak1RM: null,
                        current1RM: null,
                        mostRecent1RM: null,
                        previous1RM: null,
                        peakSet: null,
                        currentSet: null,
                        mostRecentSet: null,
                        peakReps: null,
                        currentReps: null,
                        mostRecentReps: null,
                        previousReps: null,
                        peakRepsSet: null,
                        currentRepsSet: null,
                        allTimeDate: null,
                        currentDate: null,
                        mostRecentDate: null,
                        _sessions: []
                    };
                } else if (libDef && exercisesMap[key].exerciseName !== shortName) {
                    exercisesMap[key].exerciseName = shortName;
                    exercisesMap[key].fullDisplayName = fullDisplayName;
                }

                const record = exercisesMap[key];

                (ex.sets || []).forEach(set => {
                    if (!set.completed) return;

                    const repInfo = this.parseReps(set.reps, isUnilateral);

                    if (exType === 'weight_reps') {
                        const w = parseFloat(set.weight);
                        const r = repInfo.oneRMReps;
                        const orm = this.compute1RM(w, r);
                        if (orm !== null) {
                            const setDisplay = {
                                weight: w,
                                reps: set.reps,
                                oneRMReps: r,
                                isUnilateral: isUnilateral,
                                date: workoutDate
                            };
                            if (record.peak1RM === null || orm > record.peak1RM) {
                                record.peak1RM = orm;
                                record.peakSet = setDisplay;
                                record.allTimeDate = workoutDate;
                            }
                            if (isWithin120) {
                                if (record.current1RM === null || orm > record.current1RM) {
                                    record.current1RM = orm;
                                    record.currentSet = setDisplay;
                                    record.currentDate = workoutDate;
                                }
                            }
                            if (!sessionBestMap[key] || orm > sessionBestMap[key].orm) {
                                sessionBestMap[key] = { orm, reps: r, setDisplay };
                            }
                        }
                    } else if (exType === 'reps_only') {
                        const r = repInfo.oneRMReps;
                        if (!isNaN(r) && r > 0) {
                            const setDisplay = {
                                reps: set.reps,
                                oneRMReps: r,
                                isUnilateral: isUnilateral,
                                date: workoutDate
                            };
                            if (record.peakReps === null || r > record.peakReps) {
                                record.peakReps = r;
                                record.peakRepsSet = setDisplay;
                                record.allTimeDate = workoutDate;
                            }
                            if (isWithin120) {
                                if (record.currentReps === null || r > record.currentReps) {
                                    record.currentReps = r;
                                    record.currentRepsSet = setDisplay;
                                    record.currentDate = workoutDate;
                                }
                            }
                            if (!sessionBestMap[key] || r > sessionBestMap[key].reps) {
                                sessionBestMap[key] = { orm: null, reps: r, setDisplay };
                            }
                        }
                    }
                });
            });

            Object.entries(sessionBestMap).forEach(([key, best]) => {
                const record = exercisesMap[key];
                if (!record) return;
                record._sessions.push({
                    date: workoutDate,
                    idx: workoutIdx,
                    orm: best.orm,
                    reps: best.reps,
                    setDisplay: best.setDisplay
                });
            });
        });

        const starred = this.getStarredPersonalBests();
        const mergedSourcesMap = {};
        Object.entries(pbAliases).forEach(([srcKey, dstKey]) => {
            const finalDst = this.resolvePersonalBestAlias(dstKey, dstKey);
            if (!mergedSourcesMap[finalDst]) mergedSourcesMap[finalDst] = [];
            mergedSourcesMap[finalDst].push(srcKey);
        });

        const results = [];

        Object.values(exercisesMap).forEach(rec => {
            if (rec.peak1RM === null && rec.peakReps === null) return;

            rec._sessions.sort((a, b) => (a.date - b.date) || (a.idx - b.idx));
            if (rec._sessions.length > 0) {
                const latest = rec._sessions[rec._sessions.length - 1];
                rec.mostRecentDate = latest.date;
                rec.mostRecent1RM = latest.orm;
                rec.mostRecentReps = latest.reps;
                rec.mostRecentSet = latest.setDisplay;

                if (rec._sessions.length >= 2) {
                    const prev = rec._sessions[rec._sessions.length - 2];
                    rec.previous1RM = prev.orm;
                    rec.previousReps = prev.reps;
                }
            }
            delete rec._sessions;

            const isOutOfDate = rec.type === 'reps_only' ? (rec.currentReps === null) : (rec.current1RM === null);
            const isStarred = starred.includes(rec.key) || starred.includes(rec.exerciseId) ||
                starred.includes(rec.exerciseName) || starred.includes(rec.fullDisplayName);

            results.push({
                ...rec,
                mergedSources: mergedSourcesMap[rec.key] || [],
                isOutOfDate,
                isStarred
            });
        });

        results.sort((a, b) => {
            if (a.isStarred && !b.isStarred) return -1;
            if (!a.isStarred && b.isStarred) return 1;
            return a.exerciseName.localeCompare(b.exerciseName);
        });

        return results;
    }

    getEstimated1RMForExercise(exerciseId, exerciseName) {
        const pbs = this.getPersonalBests();
        const resolvedId = exerciseId ? this.resolvePersonalBestAlias(exerciseId, exerciseName) : null;
        const lowerName = exerciseName ? exerciseName.toLowerCase() : null;
        const pb = pbs.find(p =>
            (resolvedId && (p.key === resolvedId || p.exerciseId === resolvedId)) ||
            (exerciseId && (p.key === exerciseId || p.exerciseId === exerciseId)) ||
            (lowerName && (p.exerciseName.toLowerCase() === lowerName || (p.fullDisplayName && p.fullDisplayName.toLowerCase() === lowerName)))
        );
        if (!pb || pb.type !== 'weight_reps' || pb.peak1RM === null) {
            return null;
        }

        const displayValue = pb.current1RM !== null ? pb.current1RM : pb.peak1RM;

        return {
            value: Math.round(displayValue),
            pb1RM: Math.round(pb.peak1RM),
            current1RM: pb.current1RM !== null ? Math.round(pb.current1RM) : null,
            mostRecent1RM: pb.mostRecent1RM !== null ? Math.round(pb.mostRecent1RM) : null,
            peakValue: Math.round(pb.peak1RM),
            isOutOfDate: pb.isOutOfDate,
            pbSet: pb.peakSet,
            currentSet: pb.currentSet,
            mostRecentSet: pb.mostRecentSet,
            rawSet: pb.currentSet || pb.peakSet
        };
    }

    getStarredPersonalBests() {
        if (!this.data.userSettings) this.data.userSettings = {};
        return this.data.userSettings.starredPBs || [];
    }

    toggleStarredPersonalBest(key) {
        if (!this.data.userSettings) this.data.userSettings = {};
        if (!this.data.userSettings.starredPBs) this.data.userSettings.starredPBs = [];

        const idx = this.data.userSettings.starredPBs.indexOf(key);
        if (idx === -1) {
            this.data.userSettings.starredPBs.push(key);
        } else {
            this.data.userSettings.starredPBs.splice(idx, 1);
        }
        this.save();
        return this.data.userSettings.starredPBs.includes(key);
    }

    resetPersonalBest(exerciseId, exerciseName) {
        if (!this.data.userSettings) this.data.userSettings = {};
        if (!this.data.userSettings.pbResets) this.data.userSettings.pbResets = {};

        const now = Date.now();
        if (exerciseId) {
            this.data.userSettings.pbResets[exerciseId] = now;
        }
        if (exerciseName) {
            this.data.userSettings.pbResets[exerciseName.toLowerCase()] = now;
        }
        this.save();
        return now;
    }

    clearPersonalBestReset(exerciseId, exerciseName) {
        if (!this.data.userSettings || !this.data.userSettings.pbResets) return;
        if (exerciseId) delete this.data.userSettings.pbResets[exerciseId];
        if (exerciseName) delete this.data.userSettings.pbResets[exerciseName.toLowerCase()];
        this.save();
    }

    // --- Muscle Heat Map Engine ---

    getSpecificMusclesList() {
        return [
            { name: 'Abdominals', id: 'abdominals' },
            { name: 'Upper Chest', id: 'upper_chest' },
            { name: 'Lower Chest', id: 'lower_chest' },
            { name: 'Biceps', id: 'biceps' },
            { name: 'Triceps', id: 'triceps' },
            { name: 'Quadriceps', id: 'quadriceps' },
            { name: 'Hip Flexors', id: 'hip_flexors' },
            { name: 'Groin', id: 'groin' },
            { name: 'Front Delts', id: 'front_delts' },
            { name: 'Side Delts', id: 'side_delts' },
            { name: 'Rear Delts', id: 'rear_delts' },
            { name: 'Lats', id: 'lats' },
            { name: 'Traps', id: 'traps' },
            { name: 'Rhomboids', id: 'rhomboids' },
            { name: 'Rotator Cuff', id: 'rotator_cuff' },
            { name: 'Lower Back', id: 'lower_back' },
            { name: 'Glutes', id: 'glutes' },
            { name: 'Hamstrings', id: 'hamstrings' },
            { name: 'Calves', id: 'calves' },
            { name: 'Shins', id: 'shins' },
            { name: 'Forearms', id: 'forearms' },
            { name: 'Neck', id: 'neck' }
        ];
    }

    getMuscleHeatmapScores(referenceDate = new Date()) {
        const refTime = new Date(referenceDate).getTime();
        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
        const startTime = refTime - sevenDaysMs;

        const muscleList = this.getSpecificMusclesList();
        const scores = {};
        const nameToId = {};

        muscleList.forEach(m => {
            nameToId[m.name.toLowerCase()] = m.id;
            nameToId[m.id.toLowerCase()] = m.id;
            scores[m.id] = {
                id: m.id,
                name: m.name,
                score: 0,
                rawSets: 0,
                lastTrainedDate: null,
                recentExercises: []
            };
        });

        const workouts = this.data.workouts || [];
        const libExercises = this.getExercises();
        const libMap = {};
        libExercises.forEach(e => { libMap[e.id] = e; });

        workouts.forEach(workout => {
            const workoutTime = new Date(workout.end_time || workout.start_time || 0).getTime();
            if (workoutTime < startTime || workoutTime > refTime) return;

            const ageMs = Math.max(0, refTime - workoutTime);
            const ageDays = ageMs / (24 * 60 * 60 * 1000);

            // 7-day recency decay multiplier
            let mult = 0.15;
            if (ageDays < 1) mult = 1.0;
            else if (ageDays < 2) mult = 0.85;
            else if (ageDays < 3) mult = 0.70;
            else if (ageDays < 4) mult = 0.55;
            else if (ageDays < 5) mult = 0.40;
            else if (ageDays < 6) mult = 0.25;

            (workout.exercises || []).forEach(ex => {
                const completedSets = (ex.sets || []).filter(s => s.completed).length;
                if (completedSets === 0) return;

                const exId = ex.exercise_id || ex.id;
                const libDef = libMap[exId];
                const exName = libDef ? this.getExerciseDisplayName(libDef) : (ex.name || 'Exercise');
                const specificMuscles = (libDef ? (libDef.specificMuscles || libDef.secondaryBodyParts) : (ex.specificMuscles || ex.secondaryBodyParts)) || [];

                specificMuscles.forEach(sm => {
                    const targetId = nameToId[sm.toLowerCase()] || sm.toLowerCase().replace(/\s+/g, '_');
                    if (scores[targetId]) {
                        scores[targetId].score += completedSets * mult;
                        scores[targetId].rawSets += completedSets;
                        if (!scores[targetId].lastTrainedDate || workoutTime > scores[targetId].lastTrainedDate) {
                            scores[targetId].lastTrainedDate = workoutTime;
                        }
                        if (!scores[targetId].recentExercises.includes(exName)) {
                            scores[targetId].recentExercises.push(exName);
                        }
                    }
                });
            });
        });

        return scores;
    }
}

// Global Store Instance
window.store = new DataStore();
