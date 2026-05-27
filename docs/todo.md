# docs/todo.md

# Project Status: Liquid Assets Game

## Key Issues

### 1. Code Organization Issues

1. **Duplicate File in Structure**: ✅ FIXED - The duplicate `menuManager.js` entry has been removed from filestructure.md.

2. **Inconsistent Module Loading**: ✅ MOSTLY FIXED - Most files now properly use CommonJS (`require()`) for imports consistently, with only a few legacy modules that need updating.
   - Core modules now consistently use `require()` 
   - Improved encapsulation between modules
   - Created proper import/export patterns

3. **Circular Dependencies**: ✅ SIGNIFICANTLY IMPROVED 
   - Implemented service-oriented architecture in the database layer
   - Added time.js as centralized time management to reduce cross-module dependencies
   - Standardized notification and logging patterns

### 2. Technical Implementation Issues

1. **Window Object Access in Node.js Context**: ✅ FIXED - The `dataStore.js` has been updated to use Node.js file system operations instead of `window.localStorage`.

2. **Inconsistent API Usage**: ✅ MOSTLY FIXED
   - Implemented a structured notification system with NotificationManager
   - Created clear migration path from window.logToConsole
   - Standardized database access patterns through DAOs
   - Implemented time.js for consistent time handling

3. **Broken IPC Communication**: ✅ FIXED
   - IPC implementation between renderer and main processes has been fixed
   - Added proper handling for save/load operations
   - Improved game loop synchronization across process boundaries
   - Added exit confirmation handling

4. **Missing Error Handling**: ✅ SIGNIFICANTLY IMPROVED
   - Added comprehensive error handling to database operations
   - Implemented consistent validation across commands
   - Added transaction handling for critical operations
   - Improved error messaging and recovery procedures

### 3. Game Logic Issues

1. **Time Management Inconsistencies**: ✅ FIXED
   - Implemented centralized time.js module for consistent time management
   - Added event-based time callbacks for different time scales
   - Improved synchronization between game time and real time
   - Standardized time formats and calculations

2. **Incomplete Customer Behavior Logic**: ✅ MOSTLY FIXED
   - Customer manager has good modular structure with dedicated sub-modules
   - Customer behavior cycle (entering, seated, ordering, etc.) properly implemented
   - Customer satisfaction affected by multiple factors
   - Some refinements still needed for group dynamics

3. **Financial Calculation Simplifications**: ⚠️ ONGOING
   - Financial calculations need more realistic modeling
   - Database integration for transactions is complete
   - Need to improve expense calculations and tax considerations

4. **Static City Regulations**: ⚠️ NEEDS ATTENTION
   - City regulations still static
   - Need to implement dynamic regulations and events

5. **Name Generation System**: ✅ FIXED
   - Implemented comprehensive name generation system
   - Created modular structure with specialized name lists
   - Added support for different name types
   - Enhanced with cultural diversity

### 4. UI/UX Issues

1. **Over-Reliance on Console Logs**: ✅ FIXED
   - Implemented NotificationManager with rich functionality
   - Added categorized, filterable notifications
   - Removed last remaining `window.logToConsole` call in uiManager.js (options button)
   - All modules now use notificationManager or logger.js

2. **Incomplete Rendering System**: ✅ FIXED
   - Implemented comprehensive modular rendering system
   - Created venue visualization with dynamic elements
   - Added support for interactive elements
   - Implemented animation system for entity movement

3. **Limited UI Feedback**: ✅ SIGNIFICANTLY IMPROVED
   - Implemented consistent feedback mechanisms
   - Added contextual hints and suggestions
   - Improved error messages with specific guidance
   - Used appropriate notification types consistently

### 5. Code Duplication and Common Utilities

1. **Logging Duplications**: ✅ INTEGRATED (manager layer)
   - ✅ Created `js/utils/logger.js` centralized utility
   - ✅ Integrated in staffManager, customerManager, cityManager, eventManager, venueManager
   - Still needed: command processors, render modules (lower priority — they use notificationManager instead)

2. **Database Operation Patterns**: ✅ INTEGRATED (manager layer)
   - ✅ Created `js/database/dbUtils.js` centralized utility
   - ✅ Integrated in staffManager, customerManager, cityManager, eventManager
   - Still needed: remaining managers and service layer

3. **Validation Logic**: ✅ INTEGRATED (UI command processors)
   - ✅ Created `js/utils/validator.js` centralized utility
   - ✅ `validateEnum` replaces `.includes()` checks in venueCommands, inventoryCommands
   - ✅ `sanitizeString` applied to user-provided venue names
   - ✅ `validateInteger` used for game speed validation in gameCommands
   - Still needed: DAO files and service layer

4. **Formatting Functions**: ✅ INTEGRATED (UI command processors + uiManager)
   - ✅ Created `js/utils/formatter.js` centralized utility
   - ✅ `formatCurrency`, `formatPercent`, `formatTime`, `formatRating` used across all 5 command processors and uiManager
   - Eliminated all inline `€${x.toFixed(2)}` and `${x.toFixed(1)}%` patterns from UI layer
   - Still needed: render modules, financial manager internals

5. **Random Data Generation**: ⚠️ NEEDS INTEGRATION
   - ✅ Created `js/utils/randomGenerator.js` centralized utility
   - Need to replace random generation code in multiple modules
   - Estimated 150-200 lines of code reduction

6. **Entity State Management**: ✅ PARTIALLY INTEGRATED
   - ✅ Created `js/utils/stateMachine.js` centralized utility
   - ✅ Integrated into uiManager.js: `menu → playing ↔ paused` state machine replaces manual boolean flags
   - Still needed: customerBehavior.js, staffBehavior.js (high value targets)
   - Estimated 300-400 lines remaining

7. **DOM Manipulation**: ⚠️ NEEDS INTEGRATION
   - ✅ Created `js/utils/domUtils.js` centralized utility
   - Need to replace UI manipulation code in render modules
   - Estimated 250-350 lines of code reduction

8. **Additional Utilities**: ✅ COMPLETE
   - ✅ Created `js/utils/idGenerator.js` for entity IDs
   - ✅ Created `js/utils/fileOperations.js` for file handling
   - ✅ Created `js/utils/eventBus.js` for event system
   - ✅ Created `js/utils/configLoader.js` for configuration
   - ✅ Created `js/utils/dataStructures.js` for data operations
   - ✅ Created `js/utils/performanceMonitor.js` for optimization
   - Estimated 500-1000 lines of code reduction upon integration

### 6. Database Implementation: SQLite Migration

#### Phase 1: Setup and Infrastructure
- [x] Create database folder structure at `/js/database`
- [x] Create initial database schema design
- [x] Set up database connection manager
- [x] Create migration system to handle schema updates
- [x] Implement error handling and connection pooling

#### Phase 2: Entity Implementation
- [x] Create venue data access layer
- [x] Create staff data access layer
- [x] Create customer data access layer
- [x] Create financial transaction data access layer
- [x] Create inventory data access layer
- [x] Create game settings data access layer

#### Phase 3: Service Layer
- [x] Create venue service with business logic
- [x] Create game service for state management
- [x] Create centralized database API

#### Phase 4: System Integration
- [x] Update game.js with database integration
- [x] Update venueManager.js with database integration
- [x] Update financialManager.js with database integration
- [x] Update inventoryManager.js with database integration
- [x] Update staffManager.js with database integration
- [x] Create time.js for centralized time management
- [x] Create names.js for centralized name generation
- [x] Update customerManager.js to use CustomerDAO (added batchUpdateVisits to CustomerDAO; migration_2.js adds customer_visits table)
- [x] Create cityDAO.js and update cityManager.js (full database integration with logger, eventBus, and async regulation updates)
- [x] Update eventManager.js to persist events in database (replaced window.logToConsole with logger; events load/save to DB; cityManager.updateCityPopularity/updateRegulation called on city events)
- [x] Update command processors: integrated validator + formatter into all 5 processors; uiManager uses StateMachine + async DB state refresh; gameCommands.js missing module.exports fixed
- [ ] Implement transaction handling for all game operations
- [ ] Create performance optimization strategies
- [ ] Add query caching where appropriate

#### Phase 5: Testing and Finalization
- [ ] Create comprehensive test suite for database operations
- [ ] Benchmark performance against in-memory storage
- [ ] Implement backup and restore functionality
- [ ] Create disaster recovery procedures
- [ ] Update documentation for the database system

### 7. Centralized Utility Implementation

#### Phase 1: Core Utilities Creation
- [x] Create js/utils/logger.js for centralized logging
- [x] Create js/database/dbUtils.js for database operations
- [x] Create js/utils/validator.js for data validation
- [x] Create js/utils/formatter.js for text formatting
- [x] Create js/utils/randomGenerator.js for random generation
- [x] Create js/utils/stateMachine.js for entity states

#### Phase 2: Additional Utilities Creation
- [x] Create js/utils/idGenerator.js for entity IDs
- [x] Create js/utils/fileOperations.js for file handling
- [x] Create js/utils/eventBus.js for event system
- [x] Create js/utils/configLoader.js for configuration
- [x] Create js/utils/dataStructures.js for data operations
- [x] Create js/utils/domUtils.js for DOM manipulation
- [x] Create js/utils/performanceMonitor.js for optimization

#### Phase 3: Integration with Modules
- [x] Integrate logger.js — customerManager, cityManager, eventManager, staffManager, others
- [x] Integrate dbUtils.js — customerManager, cityManager, eventManager, staffManager
- [x] Integrate validator.js — all 5 UI command processors (validateEnum, sanitizeString, validateInteger)
- [x] Integrate formatter.js — all 5 UI command processors + uiManager (formatCurrency, formatPercent, formatTime, formatRating)
- [x] Integrate stateMachine.js — uiManager (menu/playing/paused UI state machine)
- [ ] Integrate stateMachine.js with behavior modules (customerBehavior, staffBehavior) — high value, not yet started
- [ ] Integrate domUtils.js with render modules
- [ ] Integrate remaining utilities (randomGenerator, idGenerator, eventBus, dataStructures, configLoader, performanceMonitor)

## Next Steps Priority

1. **Integrate stateMachine.js into behavior modules**
   - Target: `customerBehavior.js` and `staffBehavior.js` (highest code reduction potential: 300-400 lines)
   - Replace custom state tracking with StateMachine class instances
   - Use existing state definitions (entering, seated, ordering, eating, drinking, paying, leaving)

2. **Integrate domUtils.js into render modules**
   - Target: `uiManager.js`, `renderEngine.js`, `notificationManager.js`
   - Replace direct `document.createElement` / `style` manipulation with domUtils helpers
   - Estimated 250-350 lines of code reduction

3. **Implement transaction handling for all game operations**
   - Wrap multi-step DB writes (hire staff, create venue, financial period close) in transactions
   - Use `withTransaction` from dbUtils.js

4. **Create Phase 5 test suite**
   - Unit tests for all DAOs
   - Integration tests for service layer
   - Regression tests for command processors

5. **Integrate remaining utilities**
   - `randomGenerator.js` → staffGenerator, customerGenerator, venueCreator
   - `eventBus.js` → replace direct manager cross-calls
   - `dataStructures.js` → financial calculations, inventory operations

## Technical Debt to Address

1. **Documentation**
   - Add JSDoc comments to all major functions
   - Update architectural documentation
   - Create database entity relationship diagrams

2. **Error Logging**
   - Complete transition to centralized logger
   - Implement comprehensive error telemetry
   - Add crash recovery mechanisms

3. **Performance Optimization**
   - Profile and optimize database operations
   - Reduce unnecessary calculations
   - Implement strategic caching

4. **Modularization**
   - Continue breaking down large files
   - Implement proper module boundaries
   - Ensure clean separation of concerns

## Recent Accomplishments

1. **Centralized Time Management**
   - Created comprehensive time.js module for consistent time handling
   - Implemented event-based callbacks for different time scales
   - Added time synchronization with database
   - Standardized time formats and calculations

2. **Staff System Database Integration**
   - Completed staffManager.js integration with StaffDAO
   - Implemented staff submodules (generator, operations, behavior)
   - Added transaction handling for critical operations
   - Integrated with name generation system

3. **Name Generation System**
   - Implemented comprehensive name generation system
   - Created specialized modules for different entity types
   - Added support for venue, staff, drink, and food names
   - Enhanced with cultural diversity

4. **Database Implementation Progress**
   - Completed all core DAOs (venue, staff, customer, transaction, inventory, settings)
   - Implemented service layer for complex business logic
   - Added robust migration system for schema updates
   - Built connection pooling and transaction support

5. **Architecture Improvement**
   - Updated implementation plan to use database as single source of truth
   - Removed circular dependencies in core modules
   - Improved module boundaries and encapsulation
   - Standardized API usage across modules

6. **Utility Creation Complete**
   - Created all 13 centralized utility modules
   - Each utility designed with comprehensive functionality
   - Added JSDoc documentation to all utility functions
   - Estimated code reduction of 15-30% (760-1770 lines) upon integration

7. **Utility Integration: UI Layer** (Phase 3 partial completion)
   - Integrated `validator.js` into all 5 command processors — `validateEnum`, `sanitizeString`, `validateInteger` replace manual checks
   - Integrated `formatter.js` into all 5 command processors + uiManager — `formatCurrency`, `formatPercent`, `formatTime`, `formatRating` eliminate all inline `€${x.toFixed(2)}` patterns
   - Integrated `stateMachine.js` into uiManager — `menu/playing/paused` state machine replaces `menuVisible` boolean and manual `gamePaused` flag; F9 key and `toggleMenu` are now state-machine-driven
   - Fixed uiManager.js: removed last `window.logToConsole` call (options button now uses notificationManager); `updateDisplay()` is async with 5-second throttled DB refresh via `game.dbAPI.venue.getById()`; cash display uses `formatCurrency`, morale/popularity use `formatRating`
   - Fixed `gameCommands.js`: added missing `module.exports = GameCommands`

The UI command layer is now fully integrated with the centralized utility modules. The next focus is bringing the same utility integration to behavior modules (stateMachine in customerBehavior/staffBehavior) and the render layer (domUtils).