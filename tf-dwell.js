const rawArg = typeof $argument !== "undefined" ? String($argument).trim() : "ZyNMZ79h";

function parseIds(input) {
  if (!input) return [];
  const cleaned = input.replace(/["']/g, " ");
  const tokens = cleaned.split(/[\s,;，；]+/).filter(Boolean);
  const seen = {};
  const ids = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const joinMatch =
      token.match(/testflight\.apple\.com\/join\/([A-Za-z0-9]+)/i) ||
      token.match(/\/join\/([A-Za-z0-9]+)/i);
    let id = null;
    if (joinMatch) {
      id = joinMatch[1];
    } else if (/^[A-Za-z0-9]{5,16}$/.test(token)) {
      id = token;
    }
    if (id && !seen[id]) {
      seen[id] = true;
      ids.push(id);
    }
  }
  return ids;
}

function decodeHtml(str) {
  return str
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function extractAppName(html, id) {
  const titleMatch = html.match(
    /<title>\s*Join the (.+?) beta\s*-\s*TestFlight\s*-\s*Apple\s*<\/title>/i
  );
  if (titleMatch && titleMatch[1]) {
    const name = decodeHtml(titleMatch[1].trim());
    $persistentStore.write(name, "tf-name-" + id);
    return name;
  }
  return $persistentStore.read("tf-name-" + id) || "TestFlight (" + id + ")";
}

function checkOne(id, callback) {
  const url = "https://testflight.apple.com/join/" + id;
  const key = "tf-" + id;

  $httpClient.get(
    {
      url: url,
      headers: {
        "Accept-Language": "en-us",
        "User-Agent": "Mozilla/5.0"
      }
    },
    function (error, response, data) {
      if (error || !response || !data) {
        console.log("[" + id + "] 请求失败: " + (error || "无响应"));
        callback();
        return;
      }

      if (response.status === 404) {
        console.log("[" + id + "] 链接无效 (404)");
        callback();
        return;
      }

      if (response.status !== 200) {
        console.log("[" + id + "] HTTP 状态异常: " + response.status);
        callback();
        return;
      }

      const appName = extractAppName(data, id);
      let status = "unknown";

      if (
        data.indexOf("This beta is full.") >= 0 ||
        data.indexOf("此 Beta 版测试员已满") >= 0
      ) {
        status = "full";
      } else if (
        /isn(?:'|&#39;|&apos;)t accepting|accepting any new testers|不接受任何新测试员/i.test(
          data
        )
      ) {
        status = "closed";
      } else if (
        /Join the .+ beta\s*-\s*TestFlight/i.test(data) ||
        data.indexOf("beta-status") >= 0
      ) {
        status = "open";
      }

      console.log(appName + " [" + id + "]: " + status);

      if (status === "unknown") {
        callback();
        return;
      }

      const prev = $persistentStore.read(key);
      if (status === "open" && prev !== "open") {
        $notification.post(
          appName + " 有名额了！",
          "邀请码: " + id,
          "点这里直接加入 TestFlight",
          { url: url }
        );
      }
      $persistentStore.write(status, key);
      callback();
    }
  );
}

const ids = parseIds(rawArg);
if (ids.length === 0) {
  console.log("未配置有效的 TestFlight 链接或邀请码，请在模块参数 tf 中填写");
  $done();
} else {
  let index = 0;
  function next() {
    if (index >= ids.length) {
      $done();
      return;
    }
    const id = ids[index++];
    checkOne(id, next);
  }
  next();
}
