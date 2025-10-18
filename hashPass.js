const bcrypt = require("bcrypt");

(async() => {
    const salt = await bcrypt.genSalt(10);
    const hashedPass = await bcrypt.hash("snehasish", salt);

    console.log("hashed password: ", hashedPass);
})();