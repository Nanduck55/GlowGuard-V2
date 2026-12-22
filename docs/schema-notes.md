erDiagram
    INGREDIENTS {
        string id PK "e.g. salicylic-acid"
        string name
        string[] aliases
        string description
    }

    CLASH_RULES {
        string id PK "ingredientA__ingredientB"
        string[] ingredientIds
        string severityLevel "low | moderate | high"
        string warningText
        string sourceReference
        timestamp lastUpdated
    }

    PRODUCTS {
        string id PK
        string productName
        string brand
        string category
        string lookupKey
        string[] ingredientIds
        string rawIngredientText
        boolean isCustom
        string ownerUid "null if global"
        string verificationStatus "pending | verified | rejected"
        string source "ai | manual | consultant"
        string reviewedBy "null initially"
        timestamp reviewedAt "null initially"
        timestamp updatedAt
    }

    RECOMMENDATIONS {
        string id PK
        string productId FK
        string skinType
        string starIngredient
        string recommendationNote
        boolean isVisible
        timestamp createdAt
    }

    USERS {
        string uid PK "Firebase Auth UID"
        string fullName
        string email
        string skinType
        string routineGoal
        string status
        timestamp dateJoined
    }

    USER_SHELF {
        string id PK "subcollection: users/{uid}/shelf"
        string productId FK
        timestamp addedAt
    }

    USER_ROUTINES {
        string id PK "subcollection: users/{uid}/routines"
        string routineName
        string routineType "AM | PM | daily"
    }

    ROUTINE_STEPS {
        string id PK "subcollection: .../routines/{id}/steps"
        string productId FK
        number stepOrder
        string startDate
        string duration
        string[] targetDays
        string status
    }

    ROUTINE_LOGS {
        string id PK "subcollection: users/{uid}/routineLogs"
        string routineId FK
        string stepId FK
        timestamp completedAt
    }

    PRODUCTS }o--o{ INGREDIENTS : "embeds ingredientIds[]"
    CLASH_RULES }o--|{ INGREDIENTS : "pairs 2 IDs"
    RECOMMENDATIONS }o--|| PRODUCTS : "references"
    USERS ||--o{ USER_SHELF : "contains"
    USERS ||--o{ USER_ROUTINES : "contains"
    USER_ROUTINES ||--o{ ROUTINE_STEPS : "contains"
    USERS ||--o{ ROUTINE_LOGS : "contains"
    USER_SHELF }o--|| PRODUCTS : "references"
    ROUTINE_STEPS }o--|| PRODUCTS : "references"
    ROUTINE_LOGS }o--|| ROUTINE_STEPS : "logs"
