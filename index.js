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

async function existUser(userId) {
  let existUser = false;
  try {
    let result = await db.query("select * from users where id = $1", [userId]);
    if (result.rows.length !== 0) existUser = true;
  } catch (error) {
    console.log(error);
  }
  return existUser;
}

async function checkVisisted(userId) {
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
  console.log(countries);
  return countries;
}

async function getAllUsers() {
  let users = [];
  try {
    const result = await db.query(
      "select users.id, name, colors.color_code as color from users join colors on users.color_id = colors.id"
    );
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
  if (!userId) exist = await existUser(userId);
  if (exist) countries = await checkVisisted(userId);
  let data = {
    countries: countries,
    total: countries.length,
    currentUserId: exist ? userId : null,
    users: users,
    color: exist ? users.find((u) => u.id === userId).color : "teal",
  };
  return data;
}

async function findCountry(country) {
  let rows = [];
  try {
    const result = await db.query(
      "select id, country_code FROM countries WHERE LOWER(country_name) LIKE '%' || $1 || '%';",
      [country.toLowerCase()]
    );
    rows = result.rows;
  } catch (error) {
    console.log(error);
  }
  return rows;
}

app.get("/", async (req, res) => {
  const users = await getAllUsers();
  const currentUserId = users[0] ? users[0].id : null;
  let data = await fillData(currentUserId);
  res.render("index.ejs", data);
});
app.post("/add", async (req, res) => {
  if (!req.body["userId"]) {
    let errData = fillData(null);
    errData.error = "You need to create first user!";
    return res.render("index.ejs", errData);
  }
  const userId = req.body["userId"];
  const input = req.body["country"];
  try {
    const result = await findCountry(input);
    if (result.length === 0) {
      let dataWithErr = fillData(null);
      dataWithErr.error = "There is no such country";
      return res.render("index.ejs", dataWithErr);
    }
    const data = result[0];
    const countryId = data.id;
    const countryCode = data.country_code;
    try {
      await db.query(
        "INSERT INTO visited_countries (country_id, country_code, user_id) VALUES ($1, $2, $3)",
        [countryId, countryCode, userId]
      );
      res.redirect("/");
    } catch (err) {
      console.log(err);
    }
  } catch (err) {
    console.log(err);
  }
});
app.post("/user", async (req, res) => {
  if (!req.body["userId"]) return res.render("index.ejs", errorData);
  const currentUserId = req.body["userId"];
  const users = await getAllUsers();
  const countries = users[0] ? await checkVisisted(users[0].id) : [];
  res.render("index.ejs", {
    countries: countries,
    total: countries.length,
    currentUserId: currentUserId,
    users: users,
    color: users[0] ? users[0].color : "teal",
  });
});
app.post("/new", async (req, res) => {
  //Hint: The RETURNING keyword can return the data that was inserted.
  //https://www.postgresql.org/docs/current/dml-returning.html
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
