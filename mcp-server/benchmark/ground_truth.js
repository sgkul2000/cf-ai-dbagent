/**
 * Ground Truth Dataset for pg-schema-explorer NL-to-SQL Benchmark
 *
 * Database: Pagila (PostgreSQL sample DVD rental database)
 * Schema:   public
 *
 * Each entry contains:
 *   id          - unique question number
 *   category    - difficulty/type bucket
 *   question    - natural language question fed to generate_sql
 *   sql         - canonical correct SQL (the "ground truth")
 *   expectation - what makes a result "correct" for comparison
 *                 type: 'exact_count'   → result row count must match
 *                       'exact_values'  → specific scalar values must appear
 *                       'ordered_top'   → top-N ordered rows must match exactly
 *                       'nonempty'      → any non-empty result is correct
 *
 * Total: 100 questions across 6 categories.
 */

export const groundTruth = [

  // ─── CATEGORY 1: Simple Lookups (15) ─────────────────────────────────────

  {
    id: 1,
    category: 'simple',
    question: 'List all film titles and their rental rates',
    sql: `SELECT title, rental_rate FROM film ORDER BY title`,
    expectation: { type: 'exact_count', value: 1000 },
  },
  {
    id: 2,
    category: 'simple',
    question: 'Show all film categories',
    sql: `SELECT name FROM category ORDER BY name`,
    expectation: { type: 'exact_count', value: 16 },
  },
  {
    id: 3,
    category: 'simple',
    question: 'List all languages available for films',
    sql: `SELECT name FROM language ORDER BY name`,
    expectation: { type: 'exact_count', value: 6 },
  },
  {
    id: 4,
    category: 'simple',
    question: 'Show all store IDs and their manager staff IDs',
    sql: `SELECT store_id, manager_staff_id FROM store`,
    expectation: { type: 'exact_count', value: 2 },
  },
  {
    id: 5,
    category: 'simple',
    question: 'List all active customers with their email addresses',
    sql: `SELECT first_name, last_name, email FROM customer WHERE activebool = true ORDER BY last_name`,
    expectation: { type: 'exact_count', value: 584 },
  },
  {
    id: 6,
    category: 'simple',
    question: 'Show all films rated PG-13',
    sql: `SELECT title, rating FROM film WHERE rating = 'PG-13' ORDER BY title`,
    expectation: { type: 'exact_count', value: 223 },
  },
  {
    id: 7,
    category: 'simple',
    question: 'List all countries',
    sql: `SELECT country FROM country ORDER BY country`,
    expectation: { type: 'exact_count', value: 109 },
  },
  {
    id: 8,
    category: 'simple',
    question: 'Show films with a rental duration of 7 days',
    sql: `SELECT title, rental_duration FROM film WHERE rental_duration = 7 ORDER BY title`,
    expectation: { type: 'exact_count', value: 136 },
  },
  {
    id: 9,
    category: 'simple',
    question: 'List all actors whose last name starts with W',
    sql: `SELECT first_name, last_name FROM actor WHERE last_name LIKE 'W%' ORDER BY last_name`,
    expectation: { type: 'exact_count', value: 14 },
  },
  {
    id: 10,
    category: 'simple',
    question: 'Show all films that have the special feature Trailers',
    sql: `SELECT title FROM film WHERE 'Trailers' = ANY(special_features) ORDER BY title`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 11,
    category: 'simple',
    question: 'List all staff members and whether they are active',
    sql: `SELECT first_name, last_name, active FROM staff`,
    expectation: { type: 'exact_count', value: 2 },
  },
  {
    id: 12,
    category: 'simple',
    question: 'Show films with a replacement cost greater than 25 dollars',
    sql: `SELECT title, replacement_cost FROM film WHERE replacement_cost > 25 ORDER BY replacement_cost DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 13,
    category: 'simple',
    question: 'List all distinct film ratings',
    sql: `SELECT DISTINCT rating FROM film ORDER BY rating`,
    expectation: { type: 'exact_count', value: 5 },
  },
  {
    id: 14,
    category: 'simple',
    question: 'Show customers who are inactive',
    sql: `SELECT first_name, last_name, email FROM customer WHERE activebool = false`,
    expectation: { type: 'exact_count', value: 15 },
  },
  {
    id: 15,
    category: 'simple',
    question: 'List all films longer than 3 hours',
    sql: `SELECT title, length FROM film WHERE length > 180 ORDER BY length DESC`,
    expectation: { type: 'nonempty' },
  },

  // ─── CATEGORY 2: Aggregations & Counts (15) ──────────────────────────────

  {
    id: 16,
    category: 'aggregation',
    question: 'How many films are in each rating category?',
    sql: `SELECT rating, COUNT(*) AS film_count FROM film GROUP BY rating ORDER BY film_count DESC`,
    expectation: { type: 'exact_count', value: 5 },
  },
  {
    id: 17,
    category: 'aggregation',
    question: 'What is the total number of customers?',
    sql: `SELECT COUNT(*) AS total_customers FROM customer`,
    expectation: { type: 'exact_values', values: [{ column: 'total_customers', value: 599 }] },
  },
  {
    id: 18,
    category: 'aggregation',
    question: 'What is the average rental rate of all films?',
    sql: `SELECT ROUND(AVG(rental_rate), 2) AS avg_rental_rate FROM film`,
    expectation: { type: 'exact_values', values: [{ column: 'avg_rental_rate', value: '2.98' }] },
  },
  {
    id: 19,
    category: 'aggregation',
    question: 'How many films are in each category?',
    sql: `
      SELECT c.name AS category, COUNT(fc.film_id) AS film_count
      FROM category c
      JOIN film_category fc ON c.category_id = fc.category_id
      GROUP BY c.name
      ORDER BY film_count DESC`,
    expectation: { type: 'exact_count', value: 16 },
  },
  {
    id: 20,
    category: 'aggregation',
    question: 'What is the total revenue from all payments?',
    sql: `SELECT ROUND(SUM(amount), 2) AS total_revenue FROM payment`,
    expectation: { type: 'exact_values', values: [{ column: 'total_revenue', value: '67416.51' }] },
  },
  {
    id: 21,
    category: 'aggregation',
    question: 'How many rentals has each customer made?',
    sql: `
      SELECT customer_id, COUNT(*) AS rental_count
      FROM rental
      GROUP BY customer_id
      ORDER BY rental_count DESC`,
    expectation: { type: 'exact_count', value: 599 },
  },
  {
    id: 22,
    category: 'aggregation',
    question: 'What is the average film length by rating?',
    sql: `SELECT rating, ROUND(AVG(length), 1) AS avg_length FROM film GROUP BY rating ORDER BY rating`,
    expectation: { type: 'exact_count', value: 5 },
  },
  {
    id: 23,
    category: 'aggregation',
    question: 'How many actors are there in total?',
    sql: `SELECT COUNT(*) AS total_actors FROM actor`,
    expectation: { type: 'exact_values', values: [{ column: 'total_actors', value: 200 }] },
  },
  {
    id: 24,
    category: 'aggregation',
    question: 'What is the total number of rentals per store?',
    sql: `
      SELECT i.store_id, COUNT(r.rental_id) AS rental_count
      FROM rental r
      JOIN inventory i ON r.inventory_id = i.inventory_id
      GROUP BY i.store_id
      ORDER BY i.store_id`,
    expectation: { type: 'exact_count', value: 2 },
  },
  {
    id: 25,
    category: 'aggregation',
    question: 'What is the minimum and maximum rental rate?',
    sql: `SELECT MIN(rental_rate) AS min_rate, MAX(rental_rate) AS max_rate FROM film`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 26,
    category: 'aggregation',
    question: 'How many films does each actor appear in?',
    sql: `
      SELECT a.actor_id, a.first_name, a.last_name, COUNT(fa.film_id) AS film_count
      FROM actor a
      JOIN film_actor fa ON a.actor_id = fa.actor_id
      GROUP BY a.actor_id, a.first_name, a.last_name
      ORDER BY film_count DESC`,
    expectation: { type: 'exact_count', value: 200 },
  },
  {
    id: 27,
    category: 'aggregation',
    question: 'How many inventory items are there per store?',
    sql: `SELECT store_id, COUNT(*) AS inventory_count FROM inventory GROUP BY store_id ORDER BY store_id`,
    expectation: { type: 'exact_count', value: 2 },
  },
  {
    id: 28,
    category: 'aggregation',
    question: 'What is the average payment amount?',
    sql: `SELECT ROUND(AVG(amount), 2) AS avg_payment FROM payment`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 29,
    category: 'aggregation',
    question: 'How many distinct cities are there?',
    sql: `SELECT COUNT(DISTINCT city) AS city_count FROM city`,
    expectation: { type: 'exact_values', values: [{ column: 'city_count', value: 600 }] },
  },
  {
    id: 30,
    category: 'aggregation',
    question: 'How many films have each special feature?',
    sql: `
      SELECT feature, COUNT(*) AS film_count
      FROM film, unnest(special_features) AS feature
      GROUP BY feature
      ORDER BY film_count DESC`,
    expectation: { type: 'exact_count', value: 4 },
  },

  // ─── CATEGORY 3: Multi-Table Joins (20) ──────────────────────────────────

  {
    id: 31,
    category: 'join',
    question: 'List all customers with their city and country',
    sql: `
      SELECT c.first_name, c.last_name, ci.city, co.country
      FROM customer c
      JOIN address a ON c.address_id = a.address_id
      JOIN city ci ON a.city_id = ci.city_id
      JOIN country co ON ci.country_id = co.country_id
      ORDER BY c.last_name`,
    expectation: { type: 'exact_count', value: 599 },
  },
  {
    id: 32,
    category: 'join',
    question: 'Show each film with its category name',
    sql: `
      SELECT f.title, c.name AS category
      FROM film f
      JOIN film_category fc ON f.film_id = fc.film_id
      JOIN category c ON fc.category_id = c.category_id
      ORDER BY f.title`,
    expectation: { type: 'exact_count', value: 1000 },
  },
  {
    id: 33,
    category: 'join',
    question: 'Show each film with the language it was filmed in',
    sql: `
      SELECT f.title, l.name AS language
      FROM film f
      JOIN language l ON f.language_id = l.language_id
      ORDER BY f.title`,
    expectation: { type: 'exact_count', value: 1000 },
  },
  {
    id: 34,
    category: 'join',
    question: 'List all rentals with the customer name and film title',
    sql: `
      SELECT r.rental_id, c.first_name || ' ' || c.last_name AS customer, f.title
      FROM rental r
      JOIN customer c ON r.customer_id = c.customer_id
      JOIN inventory i ON r.inventory_id = i.inventory_id
      JOIN film f ON i.film_id = f.film_id
      ORDER BY r.rental_id
      LIMIT 100`,
    expectation: { type: 'exact_count', value: 100 },
  },
  {
    id: 35,
    category: 'join',
    question: 'Show all payments with customer name and amount',
    sql: `
      SELECT c.first_name || ' ' || c.last_name AS customer, p.amount, p.payment_date
      FROM payment p
      JOIN customer c ON p.customer_id = c.customer_id
      ORDER BY p.payment_date DESC
      LIMIT 100`,
    expectation: { type: 'exact_count', value: 100 },
  },
  {
    id: 36,
    category: 'join',
    question: 'List all films along with their actors',
    sql: `
      SELECT f.title, a.first_name || ' ' || a.last_name AS actor
      FROM film f
      JOIN film_actor fa ON f.film_id = fa.film_id
      JOIN actor a ON fa.actor_id = a.actor_id
      ORDER BY f.title, a.last_name
      LIMIT 200`,
    expectation: { type: 'exact_count', value: 200 },
  },
  {
    id: 37,
    category: 'join',
    question: 'Show each store with its manager name and city',
    sql: `
      SELECT s.store_id, st.first_name || ' ' || st.last_name AS manager, ci.city
      FROM store s
      JOIN staff st ON s.manager_staff_id = st.staff_id
      JOIN address a ON s.address_id = a.address_id
      JOIN city ci ON a.city_id = ci.city_id`,
    expectation: { type: 'exact_count', value: 2 },
  },
  {
    id: 38,
    category: 'join',
    question: 'List inventory items showing store, film title, and category',
    sql: `
      SELECT i.inventory_id, i.store_id, f.title, c.name AS category
      FROM inventory i
      JOIN film f ON i.film_id = f.film_id
      JOIN film_category fc ON f.film_id = fc.film_id
      JOIN category c ON fc.category_id = c.category_id
      ORDER BY i.inventory_id
      LIMIT 50`,
    expectation: { type: 'exact_count', value: 50 },
  },
  {
    id: 39,
    category: 'join',
    question: 'Show all rentals that have not been returned yet',
    sql: `
      SELECT r.rental_id, c.first_name || ' ' || c.last_name AS customer,
             f.title, r.rental_date
      FROM rental r
      JOIN customer c ON r.customer_id = c.customer_id
      JOIN inventory i ON r.inventory_id = i.inventory_id
      JOIN film f ON i.film_id = f.film_id
      WHERE r.return_date IS NULL
      ORDER BY r.rental_date`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 40,
    category: 'join',
    question: 'List films available in store 1 with their rental rates',
    sql: `
      SELECT DISTINCT f.title, f.rental_rate
      FROM inventory i
      JOIN film f ON i.film_id = f.film_id
      WHERE i.store_id = 1
      ORDER BY f.title`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 41,
    category: 'join',
    question: 'Show films that have never been rented',
    sql: `
      SELECT f.title
      FROM film f
      WHERE f.film_id NOT IN (
          SELECT DISTINCT fi.film_id FROM inventory fi
          WHERE fi.inventory_id IN (SELECT inventory_id FROM rental)
      )
      ORDER BY f.title`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 42,
    category: 'join',
    question: 'List all actors who have appeared in Action films',
    sql: `
      SELECT DISTINCT a.first_name, a.last_name
      FROM actor a
      JOIN film_actor fa ON a.actor_id = fa.actor_id
      JOIN film_category fc ON fa.film_id = fc.film_id
      JOIN category c ON fc.category_id = c.category_id
      WHERE c.name = 'Action'
      ORDER BY a.last_name`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 43,
    category: 'join',
    question: 'Show customer payments with the staff member who processed them',
    sql: `
      SELECT c.first_name || ' ' || c.last_name AS customer,
             p.amount,
             st.first_name || ' ' || st.last_name AS staff
      FROM payment p
      JOIN customer c ON p.customer_id = c.customer_id
      JOIN staff st ON p.staff_id = st.staff_id
      LIMIT 50`,
    expectation: { type: 'exact_count', value: 50 },
  },
  {
    id: 44,
    category: 'join',
    question: 'List all films with their original language name',
    sql: `
      SELECT f.title, l.name AS original_language
      FROM film f
      LEFT JOIN language l ON f.original_language_id = l.language_id
      ORDER BY f.title`,
    expectation: { type: 'exact_count', value: 1000 },
  },
  {
    id: 45,
    category: 'join',
    question: 'Show customers in Canada',
    sql: `
      SELECT c.first_name, c.last_name, ci.city
      FROM customer c
      JOIN address a ON c.address_id = a.address_id
      JOIN city ci ON a.city_id = ci.city_id
      JOIN country co ON ci.country_id = co.country_id
      WHERE co.country = 'Canada'
      ORDER BY c.last_name`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 46,
    category: 'join',
    question: 'List all rentals with the total amount paid for each',
    sql: `
      SELECT r.rental_id, p.amount
      FROM rental r
      JOIN payment p ON r.rental_id = p.rental_id
      ORDER BY r.rental_id
      LIMIT 50`,
    expectation: { type: 'exact_count', value: 50 },
  },
  {
    id: 47,
    category: 'join',
    question: 'Show all Comedy films with their actors',
    sql: `
      SELECT f.title, a.first_name || ' ' || a.last_name AS actor
      FROM film f
      JOIN film_category fc ON f.film_id = fc.film_id
      JOIN category c ON fc.category_id = c.category_id
      JOIN film_actor fa ON f.film_id = fa.film_id
      JOIN actor a ON fa.actor_id = a.actor_id
      WHERE c.name = 'Comedy'
      ORDER BY f.title, a.last_name
      LIMIT 100`,
    expectation: { type: 'exact_count', value: 100 },
  },
  {
    id: 48,
    category: 'join',
    question: 'List all films available in both stores',
    sql: `
      SELECT f.title
      FROM film f
      WHERE f.film_id IN (SELECT film_id FROM inventory WHERE store_id = 1)
        AND f.film_id IN (SELECT film_id FROM inventory WHERE store_id = 2)
      ORDER BY f.title`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 49,
    category: 'join',
    question: 'Show staff members with their store city',
    sql: `
      SELECT st.first_name, st.last_name, ci.city
      FROM staff st
      JOIN address a ON st.address_id = a.address_id
      JOIN city ci ON a.city_id = ci.city_id`,
    expectation: { type: 'exact_count', value: 2 },
  },
  {
    id: 50,
    category: 'join',
    question: 'List customers who have rented Documentary films',
    sql: `
      SELECT DISTINCT c.first_name, c.last_name
      FROM customer c
      JOIN rental r ON c.customer_id = r.customer_id
      JOIN inventory i ON r.inventory_id = i.inventory_id
      JOIN film_category fc ON i.film_id = fc.film_id
      JOIN category cat ON fc.category_id = cat.category_id
      WHERE cat.name = 'Documentary'
      ORDER BY c.last_name`,
    expectation: { type: 'nonempty' },
  },

  // ─── CATEGORY 4: Filtered / Conditional (15) ─────────────────────────────

  {
    id: 51,
    category: 'filtered',
    question: 'Show films released in 2006 with a rental rate above 4 dollars',
    sql: `
      SELECT title, release_year, rental_rate
      FROM film
      WHERE release_year = 2006 AND rental_rate > 4
      ORDER BY rental_rate DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 52,
    category: 'filtered',
    question: 'List customers who have spent more than 100 dollars in total',
    sql: `
      SELECT c.customer_id, c.first_name, c.last_name, SUM(p.amount) AS total_spent
      FROM customer c
      JOIN payment p ON c.customer_id = p.customer_id
      GROUP BY c.customer_id, c.first_name, c.last_name
      HAVING SUM(p.amount) > 100
      ORDER BY total_spent DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 53,
    category: 'filtered',
    question: 'Which films have more than 20 actors?',
    sql: `
      SELECT f.title, COUNT(fa.actor_id) AS actor_count
      FROM film f
      JOIN film_actor fa ON f.film_id = fa.film_id
      GROUP BY f.film_id, f.title
      HAVING COUNT(fa.actor_id) > 20
      ORDER BY actor_count DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 54,
    category: 'filtered',
    question: 'Show customers who rented more than 40 films',
    sql: `
      SELECT c.customer_id, c.first_name, c.last_name, COUNT(r.rental_id) AS rentals
      FROM customer c
      JOIN rental r ON c.customer_id = r.customer_id
      GROUP BY c.customer_id, c.first_name, c.last_name
      HAVING COUNT(r.rental_id) > 40
      ORDER BY rentals DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 55,
    category: 'filtered',
    question: 'List films with both PG rating and rental rate below 2 dollars',
    sql: `
      SELECT title, rating, rental_rate
      FROM film
      WHERE rating = 'PG' AND rental_rate < 2
      ORDER BY title`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 56,
    category: 'filtered',
    question: 'Show categories with more than 60 films',
    sql: `
      SELECT c.name, COUNT(fc.film_id) AS film_count
      FROM category c
      JOIN film_category fc ON c.category_id = fc.category_id
      GROUP BY c.name
      HAVING COUNT(fc.film_id) > 60
      ORDER BY film_count DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 57,
    category: 'filtered',
    question: 'List films with a description containing the word astronaut',
    sql: `
      SELECT title, description
      FROM film
      WHERE description ILIKE '%astronaut%'
      ORDER BY title`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 58,
    category: 'filtered',
    question: 'Show payments greater than 10 dollars',
    sql: `
      SELECT payment_id, customer_id, amount, payment_date
      FROM payment
      WHERE amount > 10
      ORDER BY amount DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 59,
    category: 'filtered',
    question: 'List actors who appear in more than 40 films',
    sql: `
      SELECT a.first_name, a.last_name, COUNT(fa.film_id) AS film_count
      FROM actor a
      JOIN film_actor fa ON a.actor_id = fa.actor_id
      GROUP BY a.actor_id, a.first_name, a.last_name
      HAVING COUNT(fa.film_id) > 40
      ORDER BY film_count DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 60,
    category: 'filtered',
    question: 'Show films longer than 2 hours with NC-17 rating',
    sql: `
      SELECT title, length, rating
      FROM film
      WHERE length > 120 AND rating = 'NC-17'
      ORDER BY length DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 61,
    category: 'filtered',
    question: 'List stores that have more than 2000 inventory items',
    sql: `
      SELECT store_id, COUNT(*) AS inventory_count
      FROM inventory
      GROUP BY store_id
      HAVING COUNT(*) > 2000`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 62,
    category: 'filtered',
    question: 'Show films that were never returned after being rented',
    sql: `
      SELECT DISTINCT f.title
      FROM film f
      JOIN inventory i ON f.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      WHERE r.return_date IS NULL
      ORDER BY f.title`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 63,
    category: 'filtered',
    question: 'List customers with addresses in the United States',
    sql: `
      SELECT c.first_name, c.last_name, a.address, ci.city
      FROM customer c
      JOIN address a ON c.address_id = a.address_id
      JOIN city ci ON a.city_id = ci.city_id
      JOIN country co ON ci.country_id = co.country_id
      WHERE co.country = 'United States'
      ORDER BY c.last_name`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 64,
    category: 'filtered',
    question: 'Show films with replacement cost between 20 and 25 dollars',
    sql: `
      SELECT title, replacement_cost
      FROM film
      WHERE replacement_cost BETWEEN 20 AND 25
      ORDER BY replacement_cost`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 65,
    category: 'filtered',
    question: 'List cities in countries that start with the letter A',
    sql: `
      SELECT ci.city, co.country
      FROM city ci
      JOIN country co ON ci.country_id = co.country_id
      WHERE co.country LIKE 'A%'
      ORDER BY co.country, ci.city`,
    expectation: { type: 'nonempty' },
  },

  // ─── CATEGORY 5: Ranking / Top-N (15) ────────────────────────────────────

  {
    id: 66,
    category: 'top_n',
    question: 'Who are the top 10 customers by total amount spent?',
    sql: `
      SELECT c.customer_id, c.first_name, c.last_name,
             ROUND(SUM(p.amount), 2) AS total_spent
      FROM customer c
      JOIN payment p ON c.customer_id = p.customer_id
      GROUP BY c.customer_id, c.first_name, c.last_name
      ORDER BY total_spent DESC
      LIMIT 10`,
    expectation: { type: 'exact_count', value: 10 },
  },
  {
    id: 67,
    category: 'top_n',
    question: 'What are the top 5 most rented films?',
    sql: `
      SELECT f.title, COUNT(r.rental_id) AS rental_count
      FROM film f
      JOIN inventory i ON f.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      GROUP BY f.film_id, f.title
      ORDER BY rental_count DESC
      LIMIT 5`,
    expectation: { type: 'exact_count', value: 5 },
  },
  {
    id: 68,
    category: 'top_n',
    question: 'Which 5 actors have appeared in the most films?',
    sql: `
      SELECT a.first_name, a.last_name, COUNT(fa.film_id) AS film_count
      FROM actor a
      JOIN film_actor fa ON a.actor_id = fa.actor_id
      GROUP BY a.actor_id, a.first_name, a.last_name
      ORDER BY film_count DESC
      LIMIT 5`,
    expectation: { type: 'exact_count', value: 5 },
  },
  {
    id: 69,
    category: 'top_n',
    question: 'What are the 10 highest grossing films by total rental revenue?',
    sql: `
      SELECT f.title, ROUND(SUM(p.amount), 2) AS revenue
      FROM film f
      JOIN inventory i ON f.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      JOIN payment p ON r.rental_id = p.rental_id
      GROUP BY f.film_id, f.title
      ORDER BY revenue DESC
      LIMIT 10`,
    expectation: { type: 'exact_count', value: 10 },
  },
  {
    id: 70,
    category: 'top_n',
    question: 'Which 3 film categories generate the most revenue?',
    sql: `
      SELECT c.name AS category, ROUND(SUM(p.amount), 2) AS revenue
      FROM category c
      JOIN film_category fc ON c.category_id = fc.category_id
      JOIN film f ON fc.film_id = f.film_id
      JOIN inventory i ON f.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      JOIN payment p ON r.rental_id = p.rental_id
      GROUP BY c.name
      ORDER BY revenue DESC
      LIMIT 3`,
    expectation: { type: 'exact_count', value: 3 },
  },
  {
    id: 71,
    category: 'top_n',
    question: 'Show the 10 longest films',
    sql: `
      SELECT title, length FROM film
      ORDER BY length DESC
      LIMIT 10`,
    expectation: { type: 'exact_count', value: 10 },
  },
  {
    id: 72,
    category: 'top_n',
    question: 'Which 5 customers have made the most rentals?',
    sql: `
      SELECT c.first_name, c.last_name, COUNT(r.rental_id) AS rental_count
      FROM customer c
      JOIN rental r ON c.customer_id = r.customer_id
      GROUP BY c.customer_id, c.first_name, c.last_name
      ORDER BY rental_count DESC
      LIMIT 5`,
    expectation: { type: 'exact_count', value: 5 },
  },
  {
    id: 73,
    category: 'top_n',
    question: 'Show the top 5 countries by number of customers',
    sql: `
      SELECT co.country, COUNT(c.customer_id) AS customer_count
      FROM country co
      JOIN city ci ON co.country_id = ci.country_id
      JOIN address a ON ci.city_id = a.city_id
      JOIN customer c ON a.address_id = c.address_id
      GROUP BY co.country
      ORDER BY customer_count DESC
      LIMIT 5`,
    expectation: { type: 'exact_count', value: 5 },
  },
  {
    id: 74,
    category: 'top_n',
    question: 'What are the 5 most expensive films to replace?',
    sql: `
      SELECT title, replacement_cost
      FROM film
      ORDER BY replacement_cost DESC
      LIMIT 5`,
    expectation: { type: 'exact_count', value: 5 },
  },
  {
    id: 75,
    category: 'top_n',
    question: 'Which staff member processed the most payments?',
    sql: `
      SELECT st.first_name, st.last_name, COUNT(p.payment_id) AS payment_count
      FROM staff st
      JOIN payment p ON st.staff_id = p.staff_id
      GROUP BY st.staff_id, st.first_name, st.last_name
      ORDER BY payment_count DESC
      LIMIT 1`,
    expectation: { type: 'exact_count', value: 1 },
  },
  {
    id: 76,
    category: 'top_n',
    question: 'List the top 10 most rented film categories',
    sql: `
      SELECT c.name, COUNT(r.rental_id) AS rental_count
      FROM category c
      JOIN film_category fc ON c.category_id = fc.category_id
      JOIN inventory i ON fc.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      GROUP BY c.name
      ORDER BY rental_count DESC
      LIMIT 10`,
    expectation: { type: 'exact_count', value: 10 },
  },
  {
    id: 77,
    category: 'top_n',
    question: 'Show the 3 films with the highest rental rates',
    sql: `
      SELECT DISTINCT rental_rate FROM film ORDER BY rental_rate DESC LIMIT 3`,
    expectation: { type: 'exact_count', value: 3 },
  },
  {
    id: 78,
    category: 'top_n',
    question: 'Which 5 cities have the most customers?',
    sql: `
      SELECT ci.city, COUNT(c.customer_id) AS customer_count
      FROM city ci
      JOIN address a ON ci.city_id = a.city_id
      JOIN customer c ON a.address_id = c.address_id
      GROUP BY ci.city
      ORDER BY customer_count DESC
      LIMIT 5`,
    expectation: { type: 'exact_count', value: 5 },
  },
  {
    id: 79,
    category: 'top_n',
    question: 'What are the 10 most frequently rented films per store for store 1?',
    sql: `
      SELECT f.title, COUNT(r.rental_id) AS rental_count
      FROM film f
      JOIN inventory i ON f.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      WHERE i.store_id = 1
      GROUP BY f.film_id, f.title
      ORDER BY rental_count DESC
      LIMIT 10`,
    expectation: { type: 'exact_count', value: 10 },
  },
  {
    id: 80,
    category: 'top_n',
    question: 'Show the top 5 highest earning staff members',
    sql: `
      SELECT st.first_name, st.last_name, ROUND(SUM(p.amount), 2) AS total_collected
      FROM staff st
      JOIN payment p ON st.staff_id = p.staff_id
      GROUP BY st.staff_id, st.first_name, st.last_name
      ORDER BY total_collected DESC
      LIMIT 5`,
    expectation: { type: 'nonempty' },
  },

  // ─── CATEGORY 6: Subqueries & Complex Analytics (20) ─────────────────────

  {
    id: 81,
    category: 'complex',
    question: 'List films that are rented more often than the average film',
    sql: `
      SELECT f.title, COUNT(r.rental_id) AS rental_count
      FROM film f
      JOIN inventory i ON f.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      GROUP BY f.film_id, f.title
      HAVING COUNT(r.rental_id) > (
          SELECT AVG(rc) FROM (
              SELECT COUNT(r2.rental_id) AS rc
              FROM film f2
              JOIN inventory i2 ON f2.film_id = i2.film_id
              JOIN rental r2 ON i2.inventory_id = r2.inventory_id
              GROUP BY f2.film_id
          ) avg_sub
      )
      ORDER BY rental_count DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 82,
    category: 'complex',
    question: 'Show customers who have rented every film in the Action category',
    sql: `
      SELECT c.customer_id, c.first_name, c.last_name
      FROM customer c
      WHERE NOT EXISTS (
          SELECT fc.film_id
          FROM film_category fc
          JOIN category cat ON fc.category_id = cat.category_id
          WHERE cat.name = 'Action'
          EXCEPT
          SELECT DISTINCT i.film_id
          FROM rental r
          JOIN inventory i ON r.inventory_id = i.inventory_id
          WHERE r.customer_id = c.customer_id
      )`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 83,
    category: 'complex',
    question: 'What is the average number of rentals per customer per month?',
    sql: `
      SELECT ROUND(AVG(monthly_rentals), 2) AS avg_monthly_rentals
      FROM (
          SELECT customer_id,
                 DATE_TRUNC('month', rental_date) AS month,
                 COUNT(*) AS monthly_rentals
          FROM rental
          GROUP BY customer_id, DATE_TRUNC('month', rental_date)
      ) monthly_sub`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 84,
    category: 'complex',
    question: 'Show which month had the highest total rental revenue',
    sql: `
      SELECT DATE_TRUNC('month', p.payment_date) AS month,
             ROUND(SUM(p.amount), 2) AS revenue
      FROM payment p
      GROUP BY DATE_TRUNC('month', p.payment_date)
      ORDER BY revenue DESC
      LIMIT 1`,
    expectation: { type: 'exact_count', value: 1 },
  },
  {
    id: 85,
    category: 'complex',
    question: 'Find customers who have rented films from all 16 categories',
    sql: `
      SELECT c.customer_id, c.first_name, c.last_name, COUNT(DISTINCT cat.category_id) AS categories_rented
      FROM customer c
      JOIN rental r ON c.customer_id = r.customer_id
      JOIN inventory i ON r.inventory_id = i.inventory_id
      JOIN film_category fc ON i.film_id = fc.film_id
      JOIN category cat ON fc.category_id = cat.category_id
      GROUP BY c.customer_id, c.first_name, c.last_name
      HAVING COUNT(DISTINCT cat.category_id) = 16`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 86,
    category: 'complex',
    question: 'Show the revenue breakdown by category for store 1 versus store 2',
    sql: `
      SELECT cat.name AS category,
             ROUND(SUM(CASE WHEN i.store_id = 1 THEN p.amount ELSE 0 END), 2) AS store_1_revenue,
             ROUND(SUM(CASE WHEN i.store_id = 2 THEN p.amount ELSE 0 END), 2) AS store_2_revenue
      FROM category cat
      JOIN film_category fc ON cat.category_id = fc.category_id
      JOIN inventory i ON fc.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      JOIN payment p ON r.rental_id = p.rental_id
      GROUP BY cat.name
      ORDER BY cat.name`,
    expectation: { type: 'exact_count', value: 16 },
  },
  {
    id: 87,
    category: 'complex',
    question: 'List films that are in inventory but have never been rented',
    sql: `
      SELECT DISTINCT f.title
      FROM film f
      JOIN inventory i ON f.film_id = i.film_id
      WHERE i.inventory_id NOT IN (SELECT DISTINCT inventory_id FROM rental)
      ORDER BY f.title`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 88,
    category: 'complex',
    question: 'What percentage of films have been rented at least once?',
    sql: `
      SELECT
          ROUND(
              COUNT(DISTINCT i.film_id)::numeric / COUNT(DISTINCT f.film_id) * 100, 2
          ) AS pct_rented
      FROM film f
      LEFT JOIN inventory i ON f.film_id = i.film_id
      LEFT JOIN rental r ON i.inventory_id = r.inventory_id
      WHERE r.rental_id IS NOT NULL`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 89,
    category: 'complex',
    question: 'Show actor pairs who have appeared together in the most films',
    sql: `
      SELECT a1.first_name || ' ' || a1.last_name AS actor_1,
             a2.first_name || ' ' || a2.last_name AS actor_2,
             COUNT(*) AS shared_films
      FROM film_actor fa1
      JOIN film_actor fa2 ON fa1.film_id = fa2.film_id AND fa1.actor_id < fa2.actor_id
      JOIN actor a1 ON fa1.actor_id = a1.actor_id
      JOIN actor a2 ON fa2.actor_id = a2.actor_id
      GROUP BY a1.actor_id, a1.first_name, a1.last_name, a2.actor_id, a2.first_name, a2.last_name
      ORDER BY shared_films DESC
      LIMIT 10`,
    expectation: { type: 'exact_count', value: 10 },
  },
  {
    id: 90,
    category: 'complex',
    question: 'Calculate the average days between rental and return for each film category',
    sql: `
      SELECT cat.name AS category,
             ROUND(AVG(EXTRACT(EPOCH FROM (r.return_date - r.rental_date)) / 86400), 2) AS avg_days
      FROM rental r
      JOIN inventory i ON r.inventory_id = i.inventory_id
      JOIN film_category fc ON i.film_id = fc.film_id
      JOIN category cat ON fc.category_id = cat.category_id
      WHERE r.return_date IS NOT NULL
      GROUP BY cat.name
      ORDER BY avg_days DESC`,
    expectation: { type: 'exact_count', value: 16 },
  },
  {
    id: 91,
    category: 'complex',
    question: 'Show films where the rental revenue exceeded the replacement cost',
    sql: `
      SELECT f.title, f.replacement_cost,
             ROUND(SUM(p.amount), 2) AS total_revenue
      FROM film f
      JOIN inventory i ON f.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      JOIN payment p ON r.rental_id = p.rental_id
      GROUP BY f.film_id, f.title, f.replacement_cost
      HAVING SUM(p.amount) > f.replacement_cost
      ORDER BY total_revenue DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 92,
    category: 'complex',
    question: 'Find customers who spent more than the average customer spending',
    sql: `
      SELECT c.customer_id, c.first_name, c.last_name, ROUND(SUM(p.amount), 2) AS total_spent
      FROM customer c
      JOIN payment p ON c.customer_id = p.customer_id
      GROUP BY c.customer_id, c.first_name, c.last_name
      HAVING SUM(p.amount) > (SELECT AVG(customer_total) FROM (
          SELECT SUM(amount) AS customer_total FROM payment GROUP BY customer_id
      ) sub)
      ORDER BY total_spent DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 93,
    category: 'complex',
    question: 'Show the running total of payments over time grouped by month',
    sql: `
      SELECT
          DATE_TRUNC('month', payment_date) AS month,
          ROUND(SUM(amount), 2) AS monthly_revenue,
          ROUND(SUM(SUM(amount)) OVER (ORDER BY DATE_TRUNC('month', payment_date)), 2) AS running_total
      FROM payment
      GROUP BY DATE_TRUNC('month', payment_date)
      ORDER BY month`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 94,
    category: 'complex',
    question: 'Rank films by rental count within each category',
    sql: `
      SELECT cat.name AS category, f.title,
             COUNT(r.rental_id) AS rental_count,
             RANK() OVER (PARTITION BY cat.name ORDER BY COUNT(r.rental_id) DESC) AS rank
      FROM film f
      JOIN film_category fc ON f.film_id = fc.film_id
      JOIN category cat ON fc.category_id = cat.category_id
      JOIN inventory i ON f.film_id = i.film_id
      JOIN rental r ON i.inventory_id = r.inventory_id
      GROUP BY cat.name, f.film_id, f.title
      ORDER BY cat.name, rank
      LIMIT 50`,
    expectation: { type: 'exact_count', value: 50 },
  },
  {
    id: 95,
    category: 'complex',
    question: 'Show customers whose last rental was more than a year ago',
    sql: `
      SELECT c.customer_id, c.first_name, c.last_name, MAX(r.rental_date) AS last_rental
      FROM customer c
      JOIN rental r ON c.customer_id = r.customer_id
      GROUP BY c.customer_id, c.first_name, c.last_name
      HAVING MAX(r.rental_date) < NOW() - INTERVAL '1 year'
      ORDER BY last_rental`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 96,
    category: 'complex',
    question: 'What is the month-over-month revenue growth rate?',
    sql: `
      WITH monthly AS (
          SELECT DATE_TRUNC('month', payment_date) AS month,
                 SUM(amount) AS revenue
          FROM payment
          GROUP BY 1
      )
      SELECT month,
             ROUND(revenue, 2) AS revenue,
             ROUND(
                 (revenue - LAG(revenue) OVER (ORDER BY month)) /
                 NULLIF(LAG(revenue) OVER (ORDER BY month), 0) * 100, 2
             ) AS growth_pct
      FROM monthly
      ORDER BY month`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 97,
    category: 'complex',
    question: 'Show the top film in each category by number of rentals',
    sql: `
      WITH ranked AS (
          SELECT cat.name AS category, f.title,
                 COUNT(r.rental_id) AS rental_count,
                 ROW_NUMBER() OVER (PARTITION BY cat.name ORDER BY COUNT(r.rental_id) DESC) AS rn
          FROM category cat
          JOIN film_category fc ON cat.category_id = fc.category_id
          JOIN film f ON fc.film_id = f.film_id
          JOIN inventory i ON f.film_id = i.film_id
          JOIN rental r ON i.inventory_id = r.inventory_id
          GROUP BY cat.name, f.film_id, f.title
      )
      SELECT category, title, rental_count FROM ranked WHERE rn = 1 ORDER BY category`,
    expectation: { type: 'exact_count', value: 16 },
  },
  {
    id: 98,
    category: 'complex',
    question: 'Find customers who rented the same film more than once',
    sql: `
      SELECT c.first_name, c.last_name, f.title, COUNT(*) AS times_rented
      FROM customer c
      JOIN rental r ON c.customer_id = r.customer_id
      JOIN inventory i ON r.inventory_id = i.inventory_id
      JOIN film f ON i.film_id = f.film_id
      GROUP BY c.customer_id, c.first_name, c.last_name, f.film_id, f.title
      HAVING COUNT(*) > 1
      ORDER BY times_rented DESC`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 99,
    category: 'complex',
    question: 'Show the cohort retention: for each month customers first rented, how many rented again the following month?',
    sql: `
      WITH first_rental AS (
          SELECT customer_id,
                 DATE_TRUNC('month', MIN(rental_date)) AS cohort_month
          FROM rental GROUP BY customer_id
      ),
      next_month AS (
          SELECT r.customer_id
          FROM rental r
          JOIN first_rental fr ON r.customer_id = fr.customer_id
          WHERE DATE_TRUNC('month', r.rental_date) = fr.cohort_month + INTERVAL '1 month'
      )
      SELECT fr.cohort_month,
             COUNT(DISTINCT fr.customer_id) AS cohort_size,
             COUNT(DISTINCT nm.customer_id) AS retained,
             ROUND(COUNT(DISTINCT nm.customer_id)::numeric / COUNT(DISTINCT fr.customer_id) * 100, 1) AS retention_pct
      FROM first_rental fr
      LEFT JOIN next_month nm ON fr.customer_id = nm.customer_id
      GROUP BY fr.cohort_month
      ORDER BY fr.cohort_month`,
    expectation: { type: 'nonempty' },
  },
  {
    id: 100,
    category: 'complex',
    question: 'Identify the most profitable customer segment: customers who rent Action films vs Comedy films, compare average spend',
    sql: `
      SELECT genre_pref, ROUND(AVG(total_spent), 2) AS avg_spend, COUNT(*) AS customer_count
      FROM (
          SELECT c.customer_id,
                 SUM(p.amount) AS total_spent,
                 CASE
                     WHEN SUM(CASE WHEN cat.name = 'Action' THEN 1 ELSE 0 END) >
                          SUM(CASE WHEN cat.name = 'Comedy' THEN 1 ELSE 0 END)
                     THEN 'Action-preferring'
                     WHEN SUM(CASE WHEN cat.name = 'Comedy' THEN 1 ELSE 0 END) >
                          SUM(CASE WHEN cat.name = 'Action' THEN 1 ELSE 0 END)
                     THEN 'Comedy-preferring'
                     ELSE 'Equal'
                 END AS genre_pref
          FROM customer c
          JOIN rental r ON c.customer_id = r.customer_id
          JOIN inventory i ON r.inventory_id = i.inventory_id
          JOIN film_category fc ON i.film_id = fc.film_id
          JOIN category cat ON fc.category_id = cat.category_id
          JOIN payment p ON r.rental_id = p.rental_id
          WHERE cat.name IN ('Action', 'Comedy')
          GROUP BY c.customer_id
      ) seg
      GROUP BY genre_pref
      ORDER BY avg_spend DESC`,
    expectation: { type: 'nonempty' },
  },
];

export const CATEGORIES = {
  simple:      { label: 'Simple Lookups',             count: 15 },
  aggregation: { label: 'Aggregations & Counts',       count: 15 },
  join:        { label: 'Multi-Table Joins',           count: 20 },
  filtered:    { label: 'Filtered / Conditional',      count: 15 },
  top_n:       { label: 'Ranking / Top-N',             count: 15 },
  complex:     { label: 'Subqueries & Complex Analytics', count: 20 },
};
