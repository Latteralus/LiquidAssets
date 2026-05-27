// js/database/dao/cityDAO.js
const { DatabaseManager } = require('../databaseManager');

class CityDAO {
  constructor() {
    this.db = DatabaseManager.getInstance();
  }

  /**
   * Gets all cities from the database
   * @returns {Promise<Array>} Array of city objects
   */
  async getAllCities() {
    try {
      const cities = await this.db.query(
        `SELECT c.*, cr.opening_hour_earliest, cr.opening_hour_latest,
                cr.alcohol_license_cost, cr.max_noise_level,
                cr.health_inspection_frequency
         FROM cities c
         LEFT JOIN city_regulations cr ON c.id = cr.city_id
         ORDER BY c.name`
      );
      return cities.map(r => this.mapRecordToCity(r));
    } catch (error) {
      console.error('Error getting all cities:', error);
      throw error;
    }
  }

  /**
   * Gets a city by name
   * @param {string} name - City name
   * @returns {Promise<Object|null>} City object or null
   */
  async getCityByName(name) {
    try {
      const rows = await this.db.query(
        `SELECT c.*, cr.opening_hour_earliest, cr.opening_hour_latest,
                cr.alcohol_license_cost, cr.max_noise_level,
                cr.health_inspection_frequency
         FROM cities c
         LEFT JOIN city_regulations cr ON c.id = cr.city_id
         WHERE c.name = ?`,
        [name]
      );
      return rows.length > 0 ? this.mapRecordToCity(rows[0]) : null;
    } catch (error) {
      console.error(`Error getting city "${name}":`, error);
      throw error;
    }
  }

  /**
   * Gets a city by ID
   * @param {number} id - City ID
   * @returns {Promise<Object|null>} City object or null
   */
  async getCityById(id) {
    try {
      const rows = await this.db.query(
        `SELECT c.*, cr.opening_hour_earliest, cr.opening_hour_latest,
                cr.alcohol_license_cost, cr.max_noise_level,
                cr.health_inspection_frequency
         FROM cities c
         LEFT JOIN city_regulations cr ON c.id = cr.city_id
         WHERE c.id = ?`,
        [id]
      );
      return rows.length > 0 ? this.mapRecordToCity(rows[0]) : null;
    } catch (error) {
      console.error(`Error getting city with ID ${id}:`, error);
      throw error;
    }
  }

  /**
   * Inserts or updates a city and its regulations
   * @param {Object} cityData - City data including regulations
   * @returns {Promise<number>} City ID
   */
  async upsertCity(cityData) {
    try {
      // Check if city already exists
      const existing = await this.db.query(
        'SELECT id FROM cities WHERE name = ?',
        [cityData.name]
      );

      let cityId;

      if (existing.length > 0) {
        cityId = existing[0].id;
        await this.db.update('cities', cityId, {
          rent_multiplier: cityData.rentMultiplier,
          wage_multiplier: cityData.wageMultiplier,
          customer_affluence: cityData.customerAffluence,
          popularity: cityData.popularity || 50,
          updated_at: new Date().toISOString()
        });
      } else {
        cityId = await this.db.insert('cities', {
          name: cityData.name,
          rent_multiplier: cityData.rentMultiplier,
          wage_multiplier: cityData.wageMultiplier,
          customer_affluence: cityData.customerAffluence,
          popularity: cityData.popularity || 50
        });
      }

      // Upsert regulations
      if (cityData.regulations) {
        await this.upsertRegulations(cityId, cityData.regulations);
      }

      return cityId;
    } catch (error) {
      console.error(`Error upserting city "${cityData.name}":`, error);
      throw error;
    }
  }

  /**
   * Updates city popularity
   * @param {string} cityName - City name
   * @param {number} popularity - New popularity value (0-100)
   * @returns {Promise<boolean>} True if updated
   */
  async updateCityPopularity(cityName, popularity) {
    try {
      const clamped = Math.max(0, Math.min(100, popularity));
      const result = await this.db.query(
        `UPDATE cities SET popularity = ?, updated_at = ? WHERE name = ?`,
        [clamped, new Date().toISOString(), cityName]
      );
      return result.changes > 0;
    } catch (error) {
      console.error(`Error updating popularity for city "${cityName}":`, error);
      throw error;
    }
  }

  /**
   * Gets city regulations
   * @param {number} cityId - City ID
   * @returns {Promise<Object|null>} Regulations object or null
   */
  async getRegulations(cityId) {
    try {
      const rows = await this.db.query(
        'SELECT * FROM city_regulations WHERE city_id = ?',
        [cityId]
      );
      if (rows.length === 0) return null;
      return this.mapRecordToRegulations(rows[0]);
    } catch (error) {
      console.error(`Error getting regulations for city ${cityId}:`, error);
      throw error;
    }
  }

  /**
   * Inserts or updates city regulations
   * @param {number} cityId - City ID
   * @param {Object} regulations - Regulations data
   * @returns {Promise<void>}
   */
  async upsertRegulations(cityId, regulations) {
    try {
      const existing = await this.db.query(
        'SELECT city_id FROM city_regulations WHERE city_id = ?',
        [cityId]
      );

      const regData = {
        opening_hour_earliest: regulations.openingHours?.earliest ?? 6,
        opening_hour_latest: regulations.openingHours?.latest ?? 24,
        alcohol_license_cost: regulations.alcoholLicenseCost ?? 500,
        max_noise_level: regulations.maxNoiseLevelAllowed ?? 70,
        health_inspection_frequency: regulations.healthInspectionFrequency ?? 90,
        updated_at: new Date().toISOString()
      };

      if (existing.length > 0) {
        await this.db.query(
          `UPDATE city_regulations SET
            opening_hour_earliest = ?,
            opening_hour_latest = ?,
            alcohol_license_cost = ?,
            max_noise_level = ?,
            health_inspection_frequency = ?,
            updated_at = ?
           WHERE city_id = ?`,
          [
            regData.opening_hour_earliest,
            regData.opening_hour_latest,
            regData.alcohol_license_cost,
            regData.max_noise_level,
            regData.health_inspection_frequency,
            regData.updated_at,
            cityId
          ]
        );
      } else {
        await this.db.insert('city_regulations', { city_id: cityId, ...regData });
      }
    } catch (error) {
      console.error(`Error upserting regulations for city ${cityId}:`, error);
      throw error;
    }
  }

  /**
   * Updates a specific regulation field for a city
   * @param {string} cityName - City name
   * @param {string} field - Regulation field name
   * @param {number} value - New value
   * @returns {Promise<boolean>} True if updated
   */
  async updateRegulationField(cityName, field, value) {
    try {
      const city = await this.getCityByName(cityName);
      if (!city) return false;

      const columnMap = {
        maxNoiseLevelAllowed: 'max_noise_level',
        openingHoursLatest: 'opening_hour_latest',
        openingHoursEarliest: 'opening_hour_earliest',
        healthInspectionFrequency: 'health_inspection_frequency',
        alcoholLicenseCost: 'alcohol_license_cost'
      };

      const column = columnMap[field];
      if (!column) return false;

      await this.db.query(
        `UPDATE city_regulations SET ${column} = ?, updated_at = ? WHERE city_id = ?`,
        [value, new Date().toISOString(), city.id]
      );
      return true;
    } catch (error) {
      console.error(`Error updating regulation field "${field}" for "${cityName}":`, error);
      throw error;
    }
  }

  /**
   * Maps a database row (joined cities + city_regulations) to a city object
   * @private
   */
  mapRecordToCity(row) {
    return {
      id: row.id,
      name: row.name,
      rentMultiplier: row.rent_multiplier,
      wageMultiplier: row.wage_multiplier,
      customerAffluence: row.customer_affluence,
      popularity: row.popularity,
      regulations: {
        openingHours: {
          earliest: row.opening_hour_earliest,
          latest: row.opening_hour_latest
        },
        alcoholLicenseCost: row.alcohol_license_cost,
        maxNoiseLevelAllowed: row.max_noise_level,
        healthInspectionFrequency: row.health_inspection_frequency
      }
    };
  }

  /**
   * Maps a city_regulations row to a regulations object
   * @private
   */
  mapRecordToRegulations(row) {
    return {
      openingHours: {
        earliest: row.opening_hour_earliest,
        latest: row.opening_hour_latest
      },
      alcoholLicenseCost: row.alcohol_license_cost,
      maxNoiseLevelAllowed: row.max_noise_level,
      healthInspectionFrequency: row.health_inspection_frequency
    };
  }
}

module.exports = CityDAO;
