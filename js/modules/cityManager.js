// js/modules/cityManager.js
const { GAME_CONSTANTS, CITY_DATA } = require('../config');
const { isDatabaseAvailable, withDatabaseFallback } = require('../database/dbUtils');
const { createLogger } = require('../utils/logger');
const eventBus = require('../utils/eventBus');

class CityManager {
  constructor(game) {
    this.game = game;
    this.logger = createLogger(game);
    this.cities = {};
    this.useDatabase = isDatabaseAvailable(game, 'city');
  }

  /**
   * Initializes all cities from config, then syncs with database
   */
  async initializeCities() {
    // Build in-memory city objects from config
    GAME_CONSTANTS.CITIES.forEach(cityName => {
      const data = CITY_DATA[cityName];
      this.cities[cityName] = {
        name: cityName,
        rentMultiplier: data.rentMultiplier,
        wageMultiplier: data.wageMultiplier,
        customerAffluence: data.customerAffluence,
        popularity: 50,
        regulations: {
          openingHours: data.openingHours,
          alcoholLicenseCost: data.alcoholLicenseCost,
          maxNoiseLevelAllowed: data.noiseRestriction,
          healthInspectionFrequency: data.healthInspectionFrequency
        },
        events: [],
        venues: []
      };
    });

    // Persist to / load from database
    if (isDatabaseAvailable(this.game, 'city')) {
      this.useDatabase = true;
      await this.syncWithDatabase();
    }

    this.logger.info('City Management System initialized', 'SYSTEM');
  }

  /**
   * Syncs city data with the database (upsert all cities, then reload)
   */
  async syncWithDatabase() {
    try {
      // Try to load existing city data first
      const dbCities = await this.game.dbAPI.city.getAllCities();

      if (dbCities && dbCities.length > 0) {
        // Restore popularity and regulations from database
        for (const dbCity of dbCities) {
          if (this.cities[dbCity.name]) {
            this.cities[dbCity.name].popularity = dbCity.popularity;
            if (dbCity.regulations && dbCity.regulations.openingHours) {
              this.cities[dbCity.name].regulations = {
                openingHours: dbCity.regulations.openingHours,
                alcoholLicenseCost: dbCity.regulations.alcoholLicenseCost,
                maxNoiseLevelAllowed: dbCity.regulations.maxNoiseLevelAllowed,
                healthInspectionFrequency: dbCity.regulations.healthInspectionFrequency
              };
            }
          }
        }
      } else {
        // First run — persist all cities to database
        for (const cityName of GAME_CONSTANTS.CITIES) {
          const city = this.cities[cityName];
          await this.game.dbAPI.city.upsertCity({
            name: city.name,
            rentMultiplier: city.rentMultiplier,
            wageMultiplier: city.wageMultiplier,
            customerAffluence: city.customerAffluence,
            popularity: city.popularity,
            regulations: city.regulations
          });
        }
      }
    } catch (error) {
      this.logger.error(`Error syncing cities with database: ${error.message}`, 'DATABASE');
    }
  }

  getCities() {
    return { ...this.cities };
  }

  setCities(citiesData) {
    this.cities = { ...citiesData };
  }

  getCity(cityName) {
    return this.cities[cityName];
  }

  getCurrentCity() {
    return this.cities[this.game.state.currentCity];
  }

  setCurrentCity(cityName) {
    if (this.cities[cityName]) {
      this.game.state.currentCity = cityName;
      eventBus.emit('cityChanged', { cityName, city: this.cities[cityName] });
      return true;
    }
    return false;
  }

  getCityRentMultiplier(cityName) {
    return this.cities[cityName]?.rentMultiplier ?? 1;
  }

  getCityWageMultiplier(cityName) {
    return this.cities[cityName]?.wageMultiplier ?? 1;
  }

  getCityCustomerAffluence(cityName) {
    return this.cities[cityName]?.customerAffluence ?? 1;
  }

  getCityRegulations(cityName) {
    return { ...this.cities[cityName]?.regulations };
  }

  isWithinOpeningHoursRegulation(cityName, openingHour, closingHour) {
    const restrictions = this.cities[cityName]?.regulations?.openingHours;
    if (!restrictions) return true;

    if (closingHour < openingHour) {
      if (openingHour < restrictions.earliest) return false;
      if (closingHour > restrictions.latest && restrictions.latest < 24) return false;
    } else {
      if (openingHour < restrictions.earliest) return false;
      if (closingHour > restrictions.latest) return false;
    }

    return true;
  }

  checkNoiseCompliance(cityName, noiseLevel) {
    return noiseLevel <= (this.cities[cityName]?.regulations?.maxNoiseLevelAllowed ?? 100);
  }

  /**
   * Updates city popularity and persists to database
   * @param {string} cityName
   * @param {number} delta - Change amount (positive or negative)
   */
  async updateCityPopularity(cityName, delta) {
    if (!this.cities[cityName]) return;

    const newPop = Math.max(0, Math.min(100, this.cities[cityName].popularity + delta));
    this.cities[cityName].popularity = newPop;

    await withDatabaseFallback(
      this.game,
      'city',
      'updateCityPopularity',
      [cityName, newPop],
      async () => {
        this.logger.warning('Using in-memory fallback for city popularity update', 'DATABASE');
      }
    );

    eventBus.emit('cityPopularityChanged', { cityName, popularity: newPop });
  }

  /**
   * Updates a specific city regulation and persists to database
   * @param {string} cityName
   * @param {string} regulationType - e.g. 'noise', 'hours'
   * @param {number} delta - Change amount
   */
  async updateRegulation(cityName, regulationType, delta) {
    const city = this.cities[cityName];
    if (!city) return;

    if (regulationType === 'noise') {
      city.regulations.maxNoiseLevelAllowed = Math.max(0, city.regulations.maxNoiseLevelAllowed + delta);
      await withDatabaseFallback(
        this.game,
        'city',
        'updateRegulationField',
        [cityName, 'maxNoiseLevelAllowed', city.regulations.maxNoiseLevelAllowed],
        async () => {}
      );
    } else if (regulationType === 'hours') {
      city.regulations.openingHours.latest = Math.max(0, city.regulations.openingHours.latest + delta);
      await withDatabaseFallback(
        this.game,
        'city',
        'updateRegulationField',
        [cityName, 'openingHoursLatest', city.regulations.openingHours.latest],
        async () => {}
      );
    }

    eventBus.emit('cityRegulationChanged', { cityName, regulationType, city });
  }

  addCityEvent(cityName, event) {
    if (!this.cities[cityName]) return;
    this.cities[cityName].events.push(event);
  }

  getLatestCityEvents(cityName, count = 5) {
    return (this.cities[cityName]?.events ?? []).slice(-count);
  }

  addVenueToCity(cityName, venue) {
    if (!this.cities[cityName]) return;
    this.cities[cityName].venues.push(venue.id);
  }

  removeVenueFromCity(cityName, venueId) {
    if (!this.cities[cityName]) return;
    const index = this.cities[cityName].venues.indexOf(venueId);
    if (index !== -1) {
      this.cities[cityName].venues.splice(index, 1);
    }
  }

  getVenuesInCity(cityName) {
    return this.cities[cityName]?.venues ?? [];
  }

  getCityWithHighestPopularity() {
    let highestCity = GAME_CONSTANTS.CITIES[0];
    let highestPopularity = this.cities[highestCity]?.popularity ?? 0;

    for (const city of GAME_CONSTANTS.CITIES) {
      if ((this.cities[city]?.popularity ?? 0) > highestPopularity) {
        highestCity = city;
        highestPopularity = this.cities[city].popularity;
      }
    }

    return highestCity;
  }

  /**
   * Schedules a health inspection event for a venue via EventManager
   * @param {string} cityName
   * @param {string|number} venueId
   * @returns {Object} The scheduled event
   */
  scheduleHealthInspection(cityName, venueId) {
    const frequency = this.cities[cityName]?.regulations?.healthInspectionFrequency ?? 90;
    const daysUntilInspection = Math.floor(frequency * (0.8 + Math.random() * 0.4));

    const gameTime = this.game.timeManager
      ? this.game.timeManager.getGameTime()
      : { day: 1 };

    const inspectionEvent = {
      type: 'health_inspection',
      description: 'Health inspector visit',
      venueId,
      scheduledDay: gameTime.day + daysUntilInspection
    };

    this.addCityEvent(cityName, inspectionEvent);

    // Delegate scheduling to EventManager so it persists in database
    if (this.game.eventManager) {
      this.game.eventManager.scheduleEvent(inspectionEvent);
    }

    return inspectionEvent;
  }
}

module.exports = CityManager;
