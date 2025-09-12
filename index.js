import express from "express";
import bodyParser from "body-parser";
import pg from "pg";
import { dbConfig } from "./config/dbConfig.js";

const app = express();
const port = 3000;

const db = new pg.Client(dbConfig);
db.connect();

app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));

async function getUser(userId) {
  let user = null;
  if (userId) {
    try {
      let result = await db.query("select * from users where id = $1", [
        userId,
      ]);
      if (result.rows.length !== 0) user = result.rows[0];
    } catch (error) {
      console.log(error);
    }
  }
  return user;
}

async function getVisitedCountries(userId) {
  let countries = [];
  try {
    const result = await db.query(
      "SELECT country_code FROM visited_countries where user_id = $1",
      [userId]
    );
    result.rows.forEach((country) => {
      countries.push(country.country_code);
    });
  } catch (error) {
    console.log(error);
  }
  return countries;
}

async function getAllUsers() {
  let users = [];
  try {
    const result = await db.query("select users.id, name, color from users");
    result.rows.forEach((user) => {
      users.push(user);
    });
  } catch (error) {
    console.log(error);
  }
  return users;
}

async function fillData(userId) {
  let users = await getAllUsers();
  let countries = [];
  let exist = false;
  if (userId !== null) exist = await getUser(userId);
  if (exist) countries = await getVisitedCountries(userId);
  let user = exist ? users.find((u) => u.id === userId) : null;
  let data = {
    countries: countries,
    total: countries.length,
    currentUserId: user ? user.id : null,
    users: users,
    color: user ? user.color : "teal",
  };
  return data;
}

async function getCountry(country) {
  let rows = [];
  if (country !== "") {
    try {
      const result = await db.query(
        "select id, country_code FROM countries WHERE LOWER(country_name) LIKE '%' || $1 || '%';",
        [country.toLowerCase()]
      );
      rows = result.rows;
    } catch (error) {
      console.log(error);
    }
  }
  return rows;
}

async function addVisitedCountry(countryId, countryCode, userId) {
  try {
    const result = await db.query(
      "insert into visited_countries (country_id, country_code, user_id) values ($1, $2, $3)",
      [countryId, countryCode, userId]
    );
  } catch (err) {
    console.log(err);
  }
}

async function renderWithError(res, userId, message) {
  return (async () => {
    let data = await fillData(userId);
    data.error = message;
    res.render("index.ejs", data);
  })();
}

app.get("/", async (req, res) => {
  const users = await getAllUsers();
  const currentUserId = users[0] ? users[0].id : null;
  let data = await fillData(currentUserId);
  res.render("index.ejs", data);
});
app.post("/add", async (req, res) => {
  let finalData;
  let user = await getUser(req.body["userId"]);
  if (!user) return renderWithError(res, null, "Invalid user!");
  const country = await getCountry(req.body.country);
  if (country.length === 0)
    return renderWithError(res, user.id, "Invalid country name!");

  let visitedCountries = await getVisitedCountries(user.id);
  if (visitedCountries.includes(country[0].country_code))
    return renderWithError(
      res,
      user.id,
      "You`ve already been in this country!"
    );
  await addVisitedCountry(country[0].id, country[0].country_code, user.id);
  finalData = await fillData(user.id);
  return res.render("index.ejs", finalData);
});

app.post("/user", async (req, res) => {
  if (req.body["add"] === "new") return res.render("new.ejs");
  let user = await getUser(req.body["user"]);
  if (!user) return renderWithError(res, null, "Invalid user!");
  let data = await fillData(user.id);
  res.render("index.ejs", data);
});

async function addUser(userName, color) {
  let id;
  try {
    id = await db.query(
      "insert into users (name, color) values ($1, $2) returning id",
      [userName, color]
    );
  } catch (err) {
    console.log(err);
  }

  return id ? id : null;
}
app.post("/new", async (req, res) => {
  //Hint: The RETURNING keyword can return the data that was inserted.
  // this hint is to show the data to the inserted user
  //https://www.postgresql.org/docs/current/dml-returning.html

  if (req.body["name"] === "") return res.render("new.ejs");

  const name = req.body["name"];
  const color = req.body["color"] ? req.body["color"] : "teal";
  const newUserId = await addUser(name, color);
  let finalData = await fillData(newUserId);
  return res.render("index.ejs", finalData);
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
