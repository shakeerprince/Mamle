package com.mamle.app

import android.content.Context
import com.facebook.react.modules.network.OkHttpClientProvider
import com.facebook.react.modules.network.ReactCookieJarContainer
import okhttp3.Dns
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.net.InetAddress
import java.net.UnknownHostException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/** Keep hostname validation, SNI and the normal DNS route for unrelated requests. */
internal object ProviderNetwork : Dns {
  private val locks = setOf(
    "1filmy4wap.plus", "1filmy4wap.store", "cdn.linkshub.world", "streamtape.com"
  ).associateWith { Any() }
  private val resolver = OkHttpClient.Builder()
    .callTimeout(2500, TimeUnit.MILLISECONDS)
    .followRedirects(false)
    .build()

  private data class Answer(val until: Long, val addresses: List<InetAddress>)
  private val answers = ConcurrentHashMap<String, Answer>()
  private val retryAfter = ConcurrentHashMap<String, Long>()

  fun install(context: Context) {
    // RN networking and react-native-video both use OkHttpClientProvider.
    val base = OkHttpClientProvider.createClientBuilder(context)
      .dns(this)
      .addInterceptor { chain ->
        val request = chain.request()
        if (request.header("X-Mamle-Media-Probe") != "1") {
          chain.proceed(request)
        } else {
          val probe = request.newBuilder()
            .removeHeader("X-Mamle-Media-Probe")
            .header("Range", "bytes=0-511")
            .header("Accept-Encoding", "identity")
            .build()
          // Do not let XHR buffer gigabytes when a host ignores Range.
          chain.proceed(probe).use { response ->
            val prefix = response.peekBody(512L)
            response.newBuilder()
              .body(prefix)
              .removeHeader("Transfer-Encoding")
              .header("Content-Length", prefix.contentLength().toString())
              .build()
          }
        }
      }.build()
    OkHttpClientProvider.setOkHttpClientFactory {
      base.newBuilder().cookieJar(ReactCookieJarContainer()).build()
    }
  }

  private fun usable(ip: InetAddress) =
    !ip.isAnyLocalAddress && !ip.isLoopbackAddress && !ip.isSiteLocalAddress &&
    !ip.isLinkLocalAddress && !ip.isMulticastAddress

  override fun lookup(hostname: String): List<InetAddress> {
    val lock = locks[hostname] ?: return Dns.SYSTEM.lookup(hostname)
    // The network can substitute different publicly routable addresses.
    // Avoid any dependence on a fixed list of blocked IP addresses.
    synchronized(lock) {
      if (System.nanoTime() >= (retryAfter[hostname] ?: Long.MIN_VALUE)) {
        try {
          return encryptedLookup(hostname)
        } catch (_: UnknownHostException) {
          // Six concurrent home requests should incur only one failed DoH wait.
          retryAfter[hostname] = System.nanoTime() + TimeUnit.SECONDS.toNanos(20)
        }
      }
    }
    return Dns.SYSTEM.lookup(hostname)
  }

  // Only send the hostname, with EDNS client subnet disabled. A separate
  // system-DNS client avoids recursion and shares no app cookies or headers.
  private fun encryptedLookup(hostname: String): List<InetAddress> {
    val now = System.nanoTime()
    answers[hostname]?.let { if (now < it.until) return it.addresses }
    val request = Request.Builder()
      .url("https://dns.google/resolve?name=$hostname&type=A&edns_client_subnet=0.0.0.0/0")
      .build()
    try {
      resolver.newCall(request).execute().use { response ->
        if (!response.isSuccessful) throw UnknownHostException(hostname)
        val json = JSONObject(response.peekBody(16384L).string())
        val records = json.getJSONArray("Answer")
        if (json.getInt("Status") != 0) throw UnknownHostException(hostname)
        val addresses = mutableListOf<InetAddress>()
        var ttl = 120
        for (i in 0 until records.length()) {
          val record = records.getJSONObject(i)
          if (record.optInt("type") != 1) continue
          val octets = record.getString("data").split('.').map { it.toInt() }
          if (octets.size != 4 || octets.any { it !in 0..255 }) continue
          val ip = InetAddress.getByAddress(hostname, ByteArray(4) { octets[it].toByte() })
          if (!usable(ip)) continue
          addresses.add(ip)
          ttl = minOf(ttl, record.optInt("TTL", 0))
        }
        if (addresses.isEmpty()) throw UnknownHostException(hostname)
        answers[hostname] = Answer(now + TimeUnit.SECONDS.toNanos(ttl.toLong()), addresses)
        return addresses
      }
    } catch (e: Exception) {
      throw UnknownHostException("DNS lookup failed for $hostname").apply { initCause(e) }
    }
  }
}

